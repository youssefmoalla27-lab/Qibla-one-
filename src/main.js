const { app, BrowserWindow, WebContentsView, Menu, Notification, clipboard, dialog, ipcMain, nativeTheme, protocol, session, shell, webContents } = require('electron');
const path = require('path'), fs = require('fs'), crypto = require('crypto'), { pathToFileURL } = require('url');
const { Store } = require('./store'), { createCore, DEFAULTS, NAMES } = require('./core'), P = require('./prayer'), F = require('./filter'), O = require('./omnibox');

app.setName('Qibla One');
if (process.env.QIBLA_PROFILE) app.setPath('userData', process.env.QIBLA_PROFILE);
if (!app.requestSingleInstanceLock()) app.quit();
protocol.registerSchemesAsPrivileged([{ scheme: 'qibla', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

const isMac = process.platform === 'darwin', HOME = 'qibla://accueil/', DIR = __dirname;
const T = { rail: 68, tabs: 42, bar: 50, row: 46, panel: 400, gap: 8 };


let core, win, ui, panel, popup, settings, history, bookmarks, tracker, tabs = [], active = null, panelPage = null, seq = 0;
let banner = null, findOpen = false, findText = '', popupH = 0, popupRect = null, htmlFull = false;
const closed = [], downloads = [], allowOnce = new Set(), sessions = {};

/* ───────── Réglages ───────── */
const S = () => settings.data;
const hashPin = (pin, salt) => crypto.scryptSync(String(pin), salt, 32);
async function initSettings() {
  const dir = app.getPath('userData'); fs.mkdirSync(dir, { recursive: true });
  settings = new Store(dir, 'reglages', DEFAULTS); history = new Store(dir, 'historique', []); bookmarks = new Store(dir, 'favoris', []); tracker = new Store(dir, 'suivi', {});
  core = createCore({
    db: { settings, history, bookmarks, tracker }, cities: () => require('./data/cities.json'),
    hash: { make: pin => { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: hashPin(pin, salt).toString('hex') }; }, check: (pin, p) => crypto.timingSafeEqual(hashPin(pin, p.salt), Buffer.from(p.hash, 'hex')) },
    hooks: { emit: broadcast, look: applyLook, prayerTime, reminder: note, filter: patch => { if ('dns' in patch) applyDns(); }, done: (key, val) => { if (banner?.key === key && val) { banner = null; layout(); pushState(); } } },
  });
  await core.init();
}

/* ───────── Thème : la couleur suit le ciel ───────── */
function applyLook(l = core.look()) {
  nativeTheme.themeSource = S().theme === 'clair' ? 'light' : S().theme === 'sombre' ? 'dark' : 'system';
  if (win && !win.isDestroyed()) {
    win.setBackgroundColor(l.frame);
    if (!isMac) win.setTitleBarOverlay?.({ color: l.frame, symbolColor: l.mode === 'dark' ? '#e9edfb' : '#12283a', height: T.tabs - 2 });
  }
  broadcast('look', l);
}

/* ───────── Protocole interne qibla:// ───────── */
const PAGES = new Set(['chrome', 'suggestions', 'accueil', 'coran', 'priere', 'qibla', 'tasbih', 'invocations', 'reglages', 'bibliotheque', 'bloque', 'erreur']);
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', woff2: 'font/woff2', svg: 'image/svg+xml', png: 'image/png' };
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https: http:; connect-src 'self' https://www.mp3quran.net; media-src 'self' https://cdn.mp3quran.net; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
async function serve(req) {
  const u = new URL(req.url), page = u.hostname, headers = { 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' };
  if (!PAGES.has(page)) return new Response('Page inconnue', { status: 404 });
  if (u.pathname === '/adhan-perso' && S().adhanFile) return session.defaultSession.fetch(pathToFileURL(S().adhanFile).href, { bypassCustomProtocolHandlers: true });
  const rel = decodeURIComponent(u.pathname), file = rel === '/' ? path.join(DIR, 'pages', page + '.html') : path.normalize(path.join(DIR, rel));
  const ok = rel === '/' || ['pages', 'assets'].some(d => file.startsWith(path.join(DIR, d) + path.sep)) || ['quran.json', 'reciters.json'].some(f => file === path.join(DIR, 'data', f));
  if (!ok) return new Response('Introuvable', { status: 404, headers });
  try {
    let body = await fs.promises.readFile(file);
    if (rel === '/') { const l = core.look(); body = body.toString().replace('<html lang="fr"', `<html lang="fr" data-phase="${l.phase}" data-mode="${l.mode}"`); }
    return new Response(body, { headers: { ...headers, 'Content-Type': MIME[path.extname(file).slice(1)] || 'application/octet-stream' } });
  } catch { return new Response('Introuvable', { status: 404, headers }); }
}

/* ───────── Session web : filtrage, permissions, téléchargements ───────── */
function setupSession(ses, isWeb) {
  ses.protocol.handle('qibla', serve);
  if (!isWeb) return;
  ses.setUserAgent(ses.getUserAgent().replace(/ (Electron|Qibla One|qibla-one)\/\S+/gi, ''));
  ses.setSpellCheckerLanguages?.(['fr', 'en-US']);
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, cb) => {
    const f = S().filter, main = d.resourceType === 'mainFrame'; let host;
    try { host = new URL(d.url).hostname; } catch { return cb({}); }
    const cat = allowOnce.has(host) ? null : F.check(host, f);
    if (cat) {
      cb({ cancel: true });
      if (main) setImmediate(() => { const wc = d.webContentsId && webContents.fromId(d.webContentsId); wc?.loadURL(`qibla://bloque/?c=${cat}&u=${encodeURIComponent(d.url)}`).catch(() => {}); });
      return;
    }
    const fixed = f.safe && d.method === 'GET' && (main || d.resourceType === 'xhr' || d.resourceType === 'subFrame') ? F.safeSearch(d.url) : null;
    cb(fixed ? { redirectURL: fixed } : {});
  });
  ses.webRequest.onBeforeSendHeaders({ urls: ['https://*.youtube.com/*', 'https://*.youtube-nocookie.com/*', 'https://youtubei.googleapis.com/*'] }, (d, cb) => {
    if (S().filter.safe) d.requestHeaders['YouTube-Restrict'] = 'Strict';
    cb({ requestHeaders: d.requestHeaders });
  });
  const SILENT = new Set(['fullscreen', 'pointerLock', 'clipboard-sanitized-write', 'window-management']), ASK = { media: 'utiliser la caméra ou le micro', geolocation: 'connaître votre position', notifications: 'envoyer des notifications', 'clipboard-read': 'lire le presse-papiers' };
  const originOf = u => { try { return new URL(u).origin; } catch { return ''; } };
  ses.setPermissionRequestHandler(async (wc, perm, cb, det) => {
    if (SILENT.has(perm)) return cb(true);
    const origin = originOf(det.requestingUrl || wc.getURL());
    if (!ASK[perm] || !/^https?:/.test(origin)) return cb(false);
    const saved = S().perms[origin]?.[perm]; if (saved !== undefined) return cb(saved);
    const { response, checkboxChecked } = await dialog.showMessageBox(win, { type: 'question', message: `${new URL(origin).host} demande à ${ASK[perm]}.`, buttons: ['Refuser', 'Autoriser'], defaultId: 0, cancelId: 0, checkboxLabel: 'Retenir pour ce site', checkboxChecked: true });
    if (checkboxChecked && ses === sessions.web) { (S().perms[origin] ||= {})[perm] = response === 1; settings.save(); }
    cb(response === 1);
  });
  ses.setPermissionCheckHandler((_wc, perm, origin) => SILENT.has(perm) || S().perms[originOf(origin)]?.[perm] === true);
  ses.on('will-download', (_e, item) => {
    const dir = app.getPath('downloads'), base = path.basename(item.getFilename()) || 'fichier', ext = path.extname(base), stem = path.basename(base, ext);
    let file = path.join(dir, base); for (let i = 1; fs.existsSync(file) || downloads.some(x => x.file === file && x.state === 'progressing'); i++) file = path.join(dir, `${stem} (${i})${ext}`);
    item.setSavePath(file);
    const d = { id: ++seq, name: path.basename(file), file, url: item.getURL(), state: 'progressing', got: 0, total: item.getTotalBytes(), at: Date.now(), item };
    downloads.unshift(d); pushState(); broadcast('downloads', listDownloads());
    let last = 0;
    item.on('updated', () => { d.got = item.getReceivedBytes(); d.total = item.getTotalBytes(); if (Date.now() - last > 300) { last = Date.now(); pushState(); broadcast('downloads', listDownloads()); } });
    item.once('done', (_x, state) => { d.state = state; d.got = item.getReceivedBytes(); d.item = null; pushState(); broadcast('downloads', listDownloads()); });
  });
}
const listDownloads = () => downloads.map(({ item, ...d }) => d);
function applyDns() {
  app.configureHostResolver(S().filter.dns ? { secureDnsMode: 'secure', secureDnsServers: ['https://family.cloudflare-dns.com/dns-query'] } : { secureDnsMode: 'automatic', secureDnsServers: [] });
}

/* ───────── Onglets ───────── */
const PREFS = { preload: path.join(DIR, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false };
const isQibla = u => /^qibla:/i.test(u || '');
const cur = () => tabs.find(t => t.id === active);

function newTab(url = HOME, { background = false, priv = false, after = null, lazy = false, title = '' } = {}) {
  const t = { id: ++seq, url, title: title || 'Nouvel onglet', favicon: null, loading: false, audible: false, muted: false, priv, view: null };
  const i = after ? tabs.findIndex(x => x.id === after) + 1 : 0;
  i > 0 ? tabs.splice(i, 0, t) : tabs.push(t);
  if (!lazy) createView(t);
  if (!background) activate(t.id); else pushState();
  return t;
}
function createView(t) {
  const v = t.view = new WebContentsView({ webPreferences: { ...PREFS, partition: t.priv ? 'prive' : 'persist:web' } }), wc = v.webContents;
  v.setBorderRadius(10); v.setBackgroundColor('#ffffff'); v.setVisible(false); win.contentView.addChildView(v, 1);
  wireWeb(wc, t);
  const upd = () => { if (!wc.isDestroyed()) { t.url = wc.getURL() || t.url; pushState(); } };
  const visit = url => { if (!t.priv) core.visit(url, wc.getTitle()); };
  wc.on('did-start-loading', () => { t.loading = true; upd(); });
  wc.on('did-stop-loading', () => { t.loading = false; upd(); saveSession(); });
  wc.on('did-navigate', (_e, url) => { t.favicon = null; t.title = wc.getTitle() || t.title; v.setBackgroundColor(isQibla(url) ? core.look().frame : '#ffffff'); visit(url); if (findOpen && t.id === active) closeFind(); upd(); });
  wc.on('did-navigate-in-page', (_e, url, main) => { if (main) { visit(url); upd(); } });
  wc.on('page-title-updated', (_e, title) => { t.title = title; if (!t.priv) core.retitle(wc.getURL(), title); pushState(); });
  wc.on('page-favicon-updated', (_e, f) => { t.favicon = f.find(x => /^(https?|data):/.test(x)) || null; pushState(); });
  wc.on('audio-state-changed', e => { t.audible = e.audible; pushState(); });
  wc.on('found-in-page', (_e, r) => { if (r.finalUpdate) ui.send('app-event', 'found', { n: r.matches, i: r.activeMatchOrdinal }); });
  wc.on('enter-html-full-screen', () => { htmlFull = true; layout(); }); wc.on('leave-html-full-screen', () => { htmlFull = false; layout(); });
  wc.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit' && !wc.isDestroyed()) wc.loadURL(`qibla://erreur/?c=PLANTAGE&u=${encodeURIComponent(t.url)}`).catch(() => {}); });
  wc.loadURL(t.url).catch(() => {});
}
// Comportement commun aux onglets et aux fenêtres surgissantes
function wireWeb(wc, t) {
  wc.on('will-navigate', e => { if (!isQibla(wc.getURL()) && !/^https?:/i.test(e.url)) { e.preventDefault(); external(e.url); } });
  wc.on('did-fail-load', (_e, code, desc, url, main) => { if (main && ![-3, -20, -27].includes(code) && !isQibla(url)) wc.loadURL(`qibla://erreur/?c=${encodeURIComponent(desc || code)}&u=${encodeURIComponent(url)}`).catch(() => {}); });
  wc.setWindowOpenHandler(({ url, disposition }) => {
    if (!/^(https?:|about:blank)/i.test(url) && !(isQibla(url) && isQibla(wc.getURL()))) { external(url); return { action: 'deny' }; }
    // Fenêtres de connexion (OAuth, paiement) : elles ont besoin de garder le lien avec la page d'origine
    if (disposition === 'new-window') return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } } };
    newTab(url, { background: disposition === 'background-tab', priv: t.priv, after: t.id }); return { action: 'deny' };
  });
  wc.on('did-create-window', w => { w.removeMenu?.(); wireWeb(w.webContents, t); });
  wc.on('context-menu', (_e, p) => contextMenu(wc, p, t));
}
async function external(url) {
  if (!/^(mailto|tel|sms):/i.test(url)) return;
  const { response } = await dialog.showMessageBox(win, { type: 'question', message: 'Ouvrir ce lien avec une autre application ?', detail: url.slice(0, 300), buttons: ['Annuler', 'Ouvrir'], defaultId: 1, cancelId: 0 });
  if (response === 1) shell.openExternal(url);
}
function activate(id) {
  const t = tabs.find(x => x.id === id); if (!t) return;
  if (findOpen) closeFind();
  hidePopup(); active = id; htmlFull = false; if (!t.view) createView(t);
  for (const x of tabs) x.view?.setVisible(x === t);
  layout(); pushState(); saveSession();
  if (t.url === HOME) { ui.focus(); ui.send('app-event', 'focus-bar'); } else t.view.webContents.focus();
}
function closeTab(id) {
  const i = tabs.findIndex(t => t.id === id); if (i < 0) return;
  const [t] = tabs.splice(i, 1);
  if (!t.priv && !t.url.startsWith(HOME)) closed.push({ url: t.url, title: t.title });
  if (t.view) { win.contentView.removeChildView(t.view); t.view.webContents.close(); }
  if (t.priv && !tabs.some(x => x.priv)) { sessions.priv.clearStorageData(); sessions.priv.clearCache(); }
  if (!tabs.length) newTab(); else if (active === id) activate((tabs[i] || tabs[i - 1]).id); else pushState();
  saveSession();
}
function go(url, id = active) { hidePopup(); const t = tabs.find(x => x.id === id); if (!t?.view || !url) return; t.url = url; t.view.webContents.loadURL(url).catch(() => {}); t.view.webContents.focus(); pushState(); }
function saveSession() { S().session = tabs.filter(t => !t.priv).map(t => ({ url: t.url, title: t.title, on: t.id === active })); settings.save(); }

/* ───────── Disposition ───────── */
function layout() {
  if (!win || win.isDestroyed()) return;
  const [w, h] = win.getContentSize(), t = cur(), v = t?.view;
  if (htmlFull && v) { panel.setVisible(false); v.setBorderRadius(0); v.setBounds({ x: 0, y: 0, width: w, height: h }); return; }
  const top = T.tabs + T.bar + (banner ? T.row : 0) + (findOpen ? T.row : 0), narrow = w - T.rail - T.panel < 420;
  const pw = panelPage ? (narrow ? w - T.rail - T.gap : T.panel) : 0, H = Math.max(0, h - top - T.gap);
  panel.setVisible(!!panelPage); if (panelPage) panel.setBounds({ x: T.rail, y: top, width: pw, height: H });
  if (v) { const x = T.rail + (pw ? pw + T.gap : 0); v.setBorderRadius(10); v.setVisible(!(panelPage && narrow)); v.setBounds({ x, y: top, width: Math.max(0, w - x - T.gap), height: H }); }
  if (popupRect && popupH) popup.setBounds({ x: popupRect.x, y: popupRect.y, width: popupRect.width, height: Math.min(popupH, h - popupRect.y - 10) });
}
function openPanel(page) {
  if (page && page === panelPage) page = null;
  panelPage = page;
  // Le panneau garde sa page quand on le ferme : la récitation continue
  if (page && !panel.webContents.getURL().startsWith(`qibla://${page}/`)) panel.webContents.loadURL(`qibla://${page}/?panneau=1`);
  layout(); pushState();
}
const hidePopup = () => { popupH = 0; popup?.setVisible(false); };
function closeFind() { findOpen = false; cur()?.view?.webContents.stopFindInPage('keepSelection'); layout(); pushState(); }

/* ───────── Prières : minuteur, notification, pause ───────── */
function note(title, body) { if (Notification.isSupported()) { const n = new Notification({ title, body, silent: true }); n.on('click', () => { win.show(); win.focus(); }); n.show(); } }
async function prayerTime(key) {
  if (!S().notify[key]) return;
  const time = P.hm(Date.now(), S().city.tz);
  note(`C’est l’heure de ${NAMES[key]}`, `${time}, ${S().city.name}`);
  if (S().pauseMedia) await pauseAll();
  banner = { key, name: NAMES[key], time }; layout(); pushState();
  if (S().sound !== 'aucun') ui.send('app-event', 'sound', { kind: S().sound, volume: S().volume });
}
// Suspend sons et vidéos dans tous les onglets, cadres compris
async function pauseAll() {
  const js = 'document.querySelectorAll("video,audio").forEach(m=>m.pause())';
  const all = [...tabs.map(t => t.view?.webContents), panel.webContents].filter(wc => wc && !wc.isDestroyed());
  await Promise.race([Promise.allSettled(all.flatMap(wc => wc.mainFrame.framesInSubtree.map(f => f.executeJavaScript(js)))), new Promise(r => setTimeout(r, 1500))]);
}

/* ───────── État envoyé à l'interface ───────── */
function broadcast(name, data) { for (const wc of webContents.getAllWebContents()) if (!wc.isDestroyed() && isQibla(wc.getURL())) wc.send('app-event', name, data); }
let queued = false;
function pushState() { if (queued || !ui) return; queued = true; setImmediate(() => { queued = false; if (!ui.isDestroyed()) ui.send('app-event', 'state', state()); }); }
function state() {
  const t = cur(), nav = t?.view?.webContents.navigationHistory;
  return {
    tabs: tabs.map(({ view, ...x }) => ({ ...x, active: x.id === active })), panel: panelPage, banner, find: findOpen,
    nav: { url: t?.url || '', back: !!nav?.canGoBack(), fwd: !!nav?.canGoForward(), loading: !!t?.loading, marked: bookmarks.data.some(b => b.url === t?.url), priv: !!t?.priv, zoom: t?.view ? Math.round(t.view.webContents.getZoomFactor() * 100) : 100 },
    dl: (() => { const a = downloads.filter(d => d.state === 'progressing'); return a.length ? { n: a.length, pct: Math.round(100 * a.reduce((s, d) => s + d.got, 0) / (a.reduce((s, d) => s + d.total, 0) || 1)) } : downloads.length ? { n: 0 } : null; })(),
    full: win.isFullScreen(), maximized: win.isMaximized(),
  };
}
const toggleBookmark = () => { core.toggleBookmark(cur()); pushState(); };

/* ───────── Méthodes appelables depuis les pages qibla:// ───────── */
const httpOnly = u => { if (!/^https?:\/\//i.test(u) && !isQibla(u)) throw new Error('Adresse refusée'); return u; };
const API = {
  allowOnce(url) { core.needUnlock(); allowOnce.add(new URL(httpOnly(url)).hostname); return true; },
  meta: () => core.meta({ sizes: F.sizes, version: require('../package.json').version, chromium: process.versions.chrome, isDefault: app.isDefaultProtocolClient('https') }),
  async chooseAdhan() { const r = await dialog.showOpenDialog(win, { title: 'Choisir un fichier d’adhan', properties: ['openFile'], filters: [{ name: 'Audio', extensions: ['mp3', 'm4a', 'ogg', 'wav', 'opus', 'flac'] }] }); if (r.canceled) return core.publicSettings(); const ext = path.extname(r.filePaths[0]).toLowerCase(), dest = path.join(app.getPath('userData'), 'adhan' + ext); fs.copyFileSync(r.filePaths[0], dest); S().adhanFile = dest; S().sound = 'fichier'; settings.save(); return core.publicSettings(); },
  testSound() { ui.send('app-event', 'sound', { kind: S().sound, volume: S().volume }); },
  stopSound() { ui.send('app-event', 'sound', { kind: 'aucun' }); },
  open(url, o = {}) { httpOnly(url); o.tab ? newTab(url, { background: !!o.background, after: active }) : go(url); },
  submit(text) { const u = O.resolve(text, S().engine); if (u) go(u); },
  library: () => ({ history: history.data.slice(0, 1500), bookmarks: bookmarks.data, downloads: listDownloads() }),
  async clearData() { const { response } = await dialog.showMessageBox(win, { type: 'warning', message: 'Effacer les données de navigation ?', detail: 'L’historique, les cookies et le cache seront supprimés. Vous serez déconnecté des sites. Les favoris et le suivi des prières sont conservés.', buttons: ['Annuler', 'Effacer'], defaultId: 0, cancelId: 0 }); if (response !== 1) return false; history.data = []; history.save(); await sessions.web.clearStorageData(); await sessions.web.clearCache(); return true; },
  download(id, act) { const d = downloads.find(x => x.id === id); if (!d) return; if (act === 'cancel') d.item?.cancel(); else if (act === 'show') shell.showItemInFolder(d.file); else if (act === 'open' && d.state === 'completed') shell.openPath(d.file); },
  setDefault() { app.setAsDefaultProtocolClient('http'); app.setAsDefaultProtocolClient('https'); if (process.platform === 'win32') shell.openExternal('ms-settings:defaultapps'); return app.isDefaultProtocolClient('https'); },
};
// Réservé à la barre du navigateur
const UI_API = {
  state, tab: id => activate(id), close: id => closeTab(id), newTab: priv => newTab(HOME, { priv: !!priv }), move(id, to) { const i = tabs.findIndex(t => t.id === id); if (i < 0) return; const [t] = tabs.splice(i, 1); tabs.splice(Math.max(0, Math.min(to, tabs.length)), 0, t); pushState(); saveSession(); },
  mute(id) { const t = tabs.find(x => x.id === id); if (t?.view) { t.muted = !t.muted; t.view.webContents.setAudioMuted(t.muted); pushState(); } },
  tabMenu(id) { const t = tabs.find(x => x.id === id); if (!t) return; Menu.buildFromTemplate([{ label: 'Actualiser', click: () => t.view?.webContents.reload() }, { label: 'Dupliquer', click: () => newTab(t.url, { after: id, priv: t.priv }) }, { label: t.muted ? 'Rétablir le son' : 'Couper le son', click: () => UI_API.mute(id) }, { type: 'separator' }, { label: 'Fermer', click: () => closeTab(id) }, { label: 'Fermer les autres onglets', enabled: tabs.length > 1, click: () => tabs.filter(x => x.id !== id).map(x => x.id).forEach(closeTab) }]).popup({ window: win }); },
  back: () => cur()?.view.webContents.navigationHistory.goBack(), fwd: () => cur()?.view.webContents.navigationHistory.goForward(),
  reload: () => { const wc = cur()?.view.webContents; if (!wc) return; const u = wc.getURL(); if (/^qibla:\/\/(erreur|bloque)\//.test(u)) { const o = new URL(u).searchParams.get('u'); if (o && /^https?:/.test(o)) return go(o); } wc.isLoading() ? wc.stop() : wc.reload(); },
  home: () => go(HOME), bookmark: toggleBookmark, panel: p => openPanel(PAGES.has(p) ? p : null),
  suggest(text, rect) {
    const items = O.suggest(text, { engine: S().engine, history: cur()?.priv ? [] : history.data, bookmarks: bookmarks.data });
    popupRect = Object.fromEntries(Object.entries(rect).map(([k, v]) => [k, Math.round(v)])); popupH = items.length ? items.length * 46 + 12 : 0;
    if (!items.length) hidePopup(); else { layout(); win.contentView.addChildView(popup); popup.setVisible(true); popup.webContents.send('app-event', 'items', { items, sel: 0 }); }
    return items;
  },
  select: i => popup.webContents.send('app-event', 'select', i), hideSuggest: hidePopup,
  find(text, back) { const wc = cur()?.view.webContents; if (!wc) return; if (!text) { findText = ''; return wc.stopFindInPage('clearSelection'); } wc.findInPage(text, { forward: !back, findNext: text !== findText }); findText = text; },
  closeFind, banner() { banner = null; ui.send('app-event', 'sound', { kind: 'aucun' }); layout(); pushState(); }, menu(x, y) { mainMenu().popup({ window: win, x: Math.round(x), y: Math.round(y) }); }, focusPage: () => cur()?.view.webContents.focus(),
};
ipcMain.handle('qibla', async (e, method, args) => {
  const f = e.senderFrame; if (!f || f.parent || !isQibla(f.url)) throw new Error('Appel refusé');
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), host = new URL(f.url).hostname;
  const fn = own(API, method) ? API[method] : own(core.api, method) ? core.api[method] : host === 'chrome' && own(UI_API, method) ? UI_API[method] : host === 'suggestions' && method === 'pick' ? url => { hidePopup(); go(httpOnly(url)); } : null;
  if (!fn) throw new Error('Méthode inconnue');
  try { return { ok: await fn(...(Array.isArray(args) ? args : [])) }; } catch (err) { return { err: err.message }; }
});

/* ───────── Menus et raccourcis ───────── */
const withWc = fn => () => { const wc = cur()?.view?.webContents; if (wc) fn(wc); };
const zoom = d => withWc(wc => { wc.setZoomLevel(d === 0 ? 0 : Math.max(-4, Math.min(6, wc.getZoomLevel() + d))); pushState(); });
const cycle = d => () => { const i = tabs.findIndex(t => t.id === active); activate(tabs[(i + d + tabs.length) % tabs.length].id); };
function openPage(url) { const t = tabs.find(x => x.url.startsWith(url)); t ? activate(t.id) : cur()?.url.startsWith(HOME) ? go(url) : newTab(url, { after: active }); }
function mainMenu() {
  return Menu.buildFromTemplate([
    { label: 'Nouvel onglet', accelerator: 'CmdOrCtrl+T', click: () => newTab() }, { label: 'Nouvel onglet privé', accelerator: 'CmdOrCtrl+Shift+N', click: () => newTab(HOME, { priv: true }) },
    { label: 'Rouvrir l’onglet fermé', accelerator: 'CmdOrCtrl+Shift+T', enabled: closed.length > 0, click: reopen }, { type: 'separator' },
    { label: 'Favoris, historique et téléchargements', accelerator: 'CmdOrCtrl+H', click: () => openPage('qibla://bibliotheque/') }, { label: 'Rechercher dans la page', accelerator: 'CmdOrCtrl+F', click: openFind },
    { label: `Zoom (${Math.round((cur()?.view?.webContents.getZoomFactor() || 1) * 100)} %)`, submenu: [{ label: 'Agrandir', accelerator: 'CmdOrCtrl+Plus', click: zoom(0.5) }, { label: 'Réduire', accelerator: 'CmdOrCtrl+-', click: zoom(-0.5) }, { label: 'Taille normale', accelerator: 'CmdOrCtrl+0', click: zoom(0) }] },
    { label: 'Imprimer', accelerator: 'CmdOrCtrl+P', click: withWc(wc => wc.print()) }, { type: 'separator' }, { label: 'Réglages', accelerator: 'CmdOrCtrl+,', click: () => openPage('qibla://reglages/') }, { label: 'Quitter Qibla One', accelerator: 'CmdOrCtrl+Q', click: () => app.quit() },
  ]);
}
const reopen = () => { const c = closed.pop(); if (c) newTab(c.url); };
const openFind = () => { if (!cur()) return; findOpen = true; layout(); pushState(); ui.focus(); setTimeout(() => ui.send('app-event', 'focus-find'), 30); };
const focusBar = () => { ui.focus(); ui.send('app-event', 'focus-bar'); };
function appMenu() {
  const hid = (accelerator, click) => ({ label: accelerator, accelerator, click, visible: false, acceleratorWorksWhenHidden: true });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { label: 'Fichier', submenu: [{ label: 'Nouvel onglet', accelerator: 'CmdOrCtrl+T', click: () => newTab() }, { label: 'Nouvel onglet privé', accelerator: 'CmdOrCtrl+Shift+N', click: () => newTab(HOME, { priv: true }) }, { label: 'Fermer l’onglet', accelerator: 'CmdOrCtrl+W', click: () => closeTab(active) }, { label: 'Rouvrir l’onglet fermé', accelerator: 'CmdOrCtrl+Shift+T', click: reopen }, { label: 'Imprimer', accelerator: 'CmdOrCtrl+P', click: withWc(wc => wc.print()) }, { label: 'Quitter', accelerator: 'CmdOrCtrl+Q', click: () => app.quit() }] },
    { label: 'Édition', submenu: [{ role: 'undo', label: 'Annuler' }, { role: 'redo', label: 'Rétablir' }, { type: 'separator' }, { role: 'cut', label: 'Couper' }, { role: 'copy', label: 'Copier' }, { role: 'paste', label: 'Coller' }, { role: 'selectAll', label: 'Tout sélectionner' }, { label: 'Rechercher', accelerator: 'CmdOrCtrl+F', click: openFind }] },
    { label: 'Affichage', submenu: [{ label: 'Actualiser', accelerator: 'CmdOrCtrl+R', click: () => UI_API.reload() }, hid('F5', () => UI_API.reload()), hid('CmdOrCtrl+Shift+R', withWc(wc => wc.reloadIgnoringCache())), { label: 'Agrandir', accelerator: 'CmdOrCtrl+Plus', click: zoom(0.5) }, hid('CmdOrCtrl+=', zoom(0.5)), { label: 'Réduire', accelerator: 'CmdOrCtrl+-', click: zoom(-0.5) }, { label: 'Taille normale', accelerator: 'CmdOrCtrl+0', click: zoom(0) }, { role: 'togglefullscreen', label: 'Plein écran' }, { label: 'Outils de développement', accelerator: 'F12', click: withWc(wc => wc.toggleDevTools()) }] },
    { label: 'Navigation', submenu: [{ label: 'Barre d’adresse', accelerator: 'CmdOrCtrl+L', click: focusBar }, hid('F6', focusBar), hid('Alt+Left', () => UI_API.back()), hid('Alt+Right', () => UI_API.fwd()), hid('Alt+Home', () => UI_API.home()), hid('Ctrl+Tab', cycle(1)), hid('Ctrl+Shift+Tab', cycle(-1)), { label: 'Ajouter aux favoris', accelerator: 'CmdOrCtrl+D', click: toggleBookmark }, { label: 'Historique', accelerator: 'CmdOrCtrl+H', click: () => openPage('qibla://bibliotheque/') }, { label: 'Réglages', accelerator: 'CmdOrCtrl+,', click: () => openPage('qibla://reglages/') }, ...Array.from({ length: 9 }, (_, i) => hid('CmdOrCtrl+' + (i + 1), () => { const t = i === 8 ? tabs[tabs.length - 1] : tabs[i]; if (t) activate(t.id); }))] },
  ]));
}
function contextMenu(wc, p, t) {
  const m = [], sep = () => m.length && m[m.length - 1].type !== 'separator' && m.push({ type: 'separator' }), web = /^https?:/i;
  if (web.test(p.linkURL)) m.push({ label: 'Ouvrir dans un nouvel onglet', click: () => newTab(p.linkURL, { background: true, after: t.id, priv: t.priv }) }, { label: 'Ouvrir dans un onglet privé', click: () => newTab(p.linkURL, { priv: true, after: t.id }) }, { label: 'Copier l’adresse du lien', click: () => clipboard.writeText(p.linkURL) }), sep();
  if (p.mediaType === 'image') m.push({ label: 'Enregistrer l’image', click: () => wc.downloadURL(p.srcURL) }, { label: 'Copier l’image', click: () => wc.copyImageAt(p.x, p.y) }), sep();
  if (p.isEditable) { for (const s of p.dictionarySuggestions || []) m.push({ label: s, click: () => wc.replaceMisspelling(s) }); sep(); m.push({ role: 'undo', label: 'Annuler' }, { role: 'cut', label: 'Couper' }, { role: 'copy', label: 'Copier' }, { role: 'paste', label: 'Coller' }, { role: 'selectAll', label: 'Tout sélectionner' }); }
  else if (p.selectionText.trim()) { const q = p.selectionText.trim(); m.push({ role: 'copy', label: 'Copier' }, { label: `Rechercher « ${q.length > 30 ? q.slice(0, 30) + '…' : q} »`, click: () => newTab(O.resolve(q, S().engine), { after: t.id, priv: t.priv }) }); }
  if (!m.length) m.push({ label: 'Retour', enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() }, { label: 'Suivant', enabled: wc.navigationHistory.canGoForward(), click: () => wc.navigationHistory.goForward() }, { label: 'Actualiser', click: () => wc.reload() }, { type: 'separator' }, { label: 'Imprimer', click: () => wc.print() });
  sep(); m.push({ label: 'Inspecter', click: () => wc.inspectElement(p.x, p.y) });
  Menu.buildFromTemplate(m).popup({ window: win });
}

/* ───────── Démarrage ───────── */
const argUrl = argv => argv.slice(1).find(a => /^https?:\/\//i.test(a));
const uiView = (url, radius) => { const v = new WebContentsView({ webPreferences: PREFS }); v.setBackgroundColor('#00000000'); v.setBorderRadius(radius); v.setVisible(false); v.webContents.setWindowOpenHandler(({ url: u }) => { if (/^https?:|^qibla:/.test(u)) newTab(u); return { action: 'deny' }; }); v.webContents.on('will-navigate', e => { if (!isQibla(e.url)) { e.preventDefault(); if (/^https?:/.test(e.url)) newTab(e.url); } }); win.contentView.addChildView(v); if (url) v.webContents.loadURL(url); return v; };
function createWindow() {
  const l = core.look(), b = S().bounds;
  win = new BrowserWindow({ width: b?.width || 1280, height: b?.height || 820, minWidth: 560, minHeight: 480, title: 'Qibla One', backgroundColor: l.frame, icon: path.join(DIR, 'assets/icon.png'), titleBarStyle: 'hidden', ...(isMac ? { trafficLightPosition: { x: 14, y: 13 } } : { titleBarOverlay: { color: l.frame, symbolColor: l.mode === 'dark' ? '#e9edfb' : '#12283a', height: T.tabs - 2 } }), webPreferences: { ...PREFS, autoplayPolicy: 'no-user-gesture-required' } });
  ui = win.webContents; if (b?.max) win.maximize();
  ui.on('will-navigate', e => e.preventDefault()); ui.setWindowOpenHandler(() => ({ action: 'deny' }));
  panel = uiView(null, 10); popup = uiView('qibla://suggestions/', 12);
  for (const e of ['resize', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) win.on(e, () => { layout(); pushState(); });
  win.on('close', () => { S().bounds = { ...win.getNormalBounds(), max: win.isMaximized() }; saveSession(); for (const s of [settings, history, bookmarks, tracker]) s.flush(); });
  win.on('closed', () => { ui = null; app.quit(); });
  win.loadURL('qibla://chrome/');
  const saved = S().restore ? S().session.filter(x => /^(https?|qibla):/.test(x.url)) : [];
  for (const x of saved) newTab(x.url, { title: x.title, lazy: true, background: true });
  const url = argUrl(process.argv); if (url) newTab(url); else if (saved.length) activate(tabs[Math.max(0, saved.findIndex(x => x.on))].id); else newTab();
}
app.on('second-instance', (_e, argv) => { if (!win) return; if (win.isMinimized()) win.restore(); win.focus(); const u = argUrl(argv); if (u) newTab(u); });
app.on('open-url', (e, u) => { e.preventDefault(); if (win && /^https?:/.test(u)) newTab(u); });
app.on('window-all-closed', () => app.quit());
app.whenReady().then(async () => {
  app.setAppUserModelId?.('fr.qiblaone.navigateur');
  await initSettings();
  sessions.web = session.fromPartition('persist:web'); sessions.priv = session.fromPartition('prive');
  setupSession(session.defaultSession, false); setupSession(sessions.web, true); setupSession(sessions.priv, true);
  applyDns(); appMenu(); createWindow(); applyLook(); setInterval(() => core.tick(), 2000);
});
// Accès réservé aux tests automatiques
if (process.env.QIBLA_TEST) global.appTest = { state: () => state(), tabs: () => tabs, API: new Proxy({}, { get: (_, k) => API[k] || core.api[k] }), UI_API, prayerTime, S, panel: () => panel, popup: () => popup, win: () => win };
