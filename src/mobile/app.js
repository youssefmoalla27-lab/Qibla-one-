// Navigateur sur téléphone : ce fichier tient le rôle de src/main.js. Android fournit les vues Web,
// les alarmes et le stockage ; toutes les décisions se prennent ici.
const { createCore, merge, DEFAULTS } = require('../core'), O = require('../omnibox'), sizes = require('../data/block-sizes.json');
const VERSION = require('../../package.json').version, HOME = 'qibla://accueil/';

/* ───────── Liaison avec Android ───────── */
const wait = new Map(), events = {}, subs = []; let seq = 0;
const cmd = (m, a = {}) => qiblaNatif.postMessage(JSON.stringify({ m, a }));
const ask = (m, a = {}) => new Promise((ok, ko) => { const id = ++seq; wait.set(id, [ok, ko]); qiblaNatif.postMessage(JSON.stringify({ id, m, a })); });
qiblaNatif.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); if (w) m.err ? w[0 + 1](new Error(m.err)) : w[0](m.ok); } else events[m.ev]?.(m.data || {}); };
const emit = (name, data) => { subs.forEach(f => f(name, data)); cmd('diffuser', { name, data }); };
window.qibla = { platform: 'android', on: f => subs.push(f), call: async (m, ...a) => { try { return { ok: await run(m, a) }; } catch (e) { return { err: e.message }; } } };
const load = src => new Promise(r => { const s = document.createElement('script'); s.src = src; s.onload = r; document.body.append(s); });

/* ───────── État ───────── */
const files = { settings: 'reglages', history: 'historique', bookmarks: 'favoris', tracker: 'suivi' }, db = {}; let core, caps, cityList;
const cities = async () => cityList ||= await (await fetch('/data/cities.json')).json();
function store(key, saved) { const empty = { settings: DEFAULTS, history: [], bookmarks: [], tracker: {} }[key]; let data = JSON.parse(JSON.stringify(empty)); try { if (saved) { const v = JSON.parse(saved); data = Array.isArray(empty) ? v : merge(data, v); } } catch {} let t; const flush = () => { clearTimeout(t); t = 0; cmd('ecrire', { name: files[key], text: JSON.stringify(o.data) }); }; const o = { data, flush, save: () => { clearTimeout(t); t = setTimeout(flush, 300); }, pending: () => !!t }; return o; }
// Les vues Web recouvrent cette page : le message doit venir d'Android pour rester visible
const toast = text => cmd('toast', { text });
let tabs = [], active = null, panel = null, over = null, findOn = false, nid = 0; const closed = [], S = () => db.settings.data;
const cur = () => tabs.find(t => t.id === active), isQibla = u => /^qibla:/i.test(u || '');

const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const derive = async (pin, salt) => b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: un64(salt), iterations: 210000 }, await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']), 256));
const hash = { make: async pin => { const salt = b64(crypto.getRandomValues(new Uint8Array(16))); return { salt, hash: await derive(pin, salt) }; }, check: async (pin, p) => await derive(pin, p.salt) === p.hash };
const pushFilter = once => { const { dns, ...f } = S().filter; cmd('filtre', { ...f, once }); };
const schedule = () => cmd('alarmes', { list: core.alarms(), sound: S().sound, volume: S().volume, pause: S().pauseMedia });

/* ───────── Onglets ───────── */
function open(url = HOME, { priv = false, bg = false, after = null, id = null, lazy = false, title = '' } = {}) {
  if (priv && !caps.prive) { toast('La navigation privée demande une version plus récente d’Android System WebView.'); return null; }
  const t = { id: id || 'o' + Date.now().toString(36) + ++nid, url, title: title || 'Nouvel onglet', icon: null, priv, live: !!id, back: false, fwd: false, loading: false, progress: 0, used: Date.now() };
  const i = after ? tabs.findIndex(x => x.id === after) + 1 : 0; i > 0 ? tabs.splice(i, 0, t) : tabs.push(t);
  if (!bg) show(t.id); else { if (!lazy) wake(t); render(); saveSession(); }
  return t;
}
function wake(t) {
  if (t.live) return; t.live = true; cmd('onglet.creer', { id: t.id, url: t.url, priv: t.priv });
  // Au-delà de six pages en mémoire, la plus ancienne est libérée et sera rechargée au besoin
  const old = tabs.filter(x => x.live && x.id !== active && x !== t && !x.priv).sort((a, b) => a.used - b.used); if (old.length > 5) { old[0].live = false; cmd('onglet.fermer', { id: old[0].id }); }
}
function show(id) { const t = tabs.find(x => x.id === id); if (!t) return; if (findOn) closeFind(); active = id; t.used = Date.now(); wake(t); panel = null; setOver(null); cmd('onglet.montrer', { id }); render(); saveSession(); }
function close(id, stay) {
  const i = tabs.findIndex(t => t.id === id); if (i < 0) return; const [t] = tabs.splice(i, 1);
  if (!t.priv && !t.url.startsWith(HOME)) closed.push(t.url); if (t.live) cmd('onglet.fermer', { id });
  if (t.priv && !tabs.some(x => x.priv)) cmd('prive.effacer');
  if (active === id) { const n = tabs[i] || tabs[i - 1]; if (n) { show(n.id); if (stay) openTabs(); } else open(); } else { render(); saveSession(); if (stay) openTabs(); }
}
function go(url) { const t = cur(); if (!t || !url) return; if (panel) openPanel(null); setOver(null); t.url = url; cmd('onglet.charger', { id: t.id, url }); render(); }
const saveSession = () => { S().session = tabs.filter(t => !t.priv).map(t => ({ url: t.url, title: t.title, on: t.id === active })); db.settings.save(); };
function openPanel(p) { if (p === panel) p = null; panel = p; setOver(null); cmd('panneau', { page: p }); render(); }

/* ───────── Méthodes appelées par les pages internes ───────── */
const safe = u => { if (!/^https?:\/\//i.test(u) && !isQibla(u)) throw new Error('Adresse refusée'); return u; };
const API = {
  open(url, o = {}) { safe(url); const m = /^qibla:\/\/(coran|priere|qibla|tasbih|invocations)\//.exec(url); if (m && panel && !o.tab) { panel = m[1]; cmd('panneau', { page: m[1], url }); return render(); } o.tab ? open(url, { after: active }) : go(url); },
  submit(text) { const u = O.resolve(text, S().engine); if (u) go(u); },
  allowOnce(url) { core.needUnlock(); pushFilter(new URL(safe(url)).hostname); return true; },
  meta: () => core.meta({ sizes, version: VERSION, chromium: caps.webview, mobile: true, exact: caps.exact }),
  async library() { return { history: db.history.data.slice(0, 1500), bookmarks: db.bookmarks.data, downloads: await ask('telechargements') }; },
  download: (id, act) => cmd('telechargement', { id, act }),
  async chooseAdhan() { const f = await ask('choisirAdhan'); if (f) { S().adhanFile = f; S().sound = 'fichier'; db.settings.save(); schedule(); } return core.publicSettings(); },
  testSound: () => cmd('son', { kind: S().sound, volume: S().volume }), stopSound: () => cmd('son', { kind: 'aucun' }),
  async clearData() { if (!await ask('confirmer', { title: 'Effacer les données de navigation ?', text: 'L’historique, les cookies et le cache seront supprimés. Vous serez déconnecté des sites. Les favoris et le suivi des prières sont conservés.', ok: 'Effacer' })) return false; db.history.data = []; db.history.save(); await ask('effacer'); return true; },
  setDefault: async () => { await ask('parDefaut'); return false; },
  async locate() { const p = await ask('position'); return core.api.setCity(await core.nearest(p.lat, p.lng)); },
  reminders: () => ask('rappels'), askReminders: async () => { const r = await ask('demanderRappels'); schedule(); return r; },
  compass: on => cmd('boussole', { on: !!on, lat: S().city.lat, lng: S().city.lng }), playing: (on, title) => cmd('recitation', { on: !!on, title: String(title || '').slice(0, 120) }), print: () => cmd('imprimer'), copy: text => cmd('copier', { text: String(text) }),
};
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
async function run(m, a) { const f = own(API, m) ? API[m] : own(core.api, m) ? core.api[m] : null; if (!f) throw new Error('Méthode inconnue'); return f(...(Array.isArray(a) ? a : [])); }

/* ───────── Événements venus d'Android ───────── */
Object.assign(events, {
  async appel({ de, id, m, a }) { let r; try { r = { ok: await run(m, a) }; } catch (e) { r = { err: e.message }; } cmd('repondre', { de, id, ...r }); },
  page(d) {
    const t = tabs.find(x => x.id === d.id); if (!t) return; if (d.url && d.url !== t.url) { t.icon = null; if (findOn && t.id === active) closeFind(); }
    for (const k of ['url', 'title', 'icon', 'back', 'fwd', 'loading', 'progress']) if (k in d) t[k] = d[k]; render(); if ('url' in d || 'title' in d) saveSession();
  },
  visite: ({ id, url, title }) => { const t = tabs.find(x => x.id === id); if (t && !t.priv) core.visit(url, title); }, titre: ({ id, url, title }) => { const t = tabs.find(x => x.id === id); if (t && !t.priv) core.retitle(url, title); },
  // Fenêtre ouverte par un site : la vue existe déjà côté Android
  fenetre: ({ id, parent }) => { const p = tabs.find(t => t.id === parent); open('', { id, priv: !!p?.priv, after: parent }); },
  ouvrir: ({ url, priv, bg, parent }) => { if (/^https?:/i.test(url)) { open(url, { priv, bg, after: parent }); if (bg) toast('Ouvert dans un nouvel onglet'); } },
  fermer: ({ id }) => close(id), liberee: ({ id, plante }) => { const t = tabs.find(x => x.id === id); if (t) { t.live = false; if (plante) t.url = `qibla://erreur/?u=${encodeURIComponent(full(t.url))}&c=PLANTAGE`; if (id === active) { wake(t); cmd('onglet.montrer', { id }); } } },
  trouve: ({ n, i }) => { $('#cnt').textContent = !$('#find input').value ? '' : n ? `${i} sur ${n}` : 'Aucun'; },
  marges: insets, reprise() { core.tick(); core.prayerChanged(); }, sauver() { for (const k in db) if (db[k].pending()) db[k].flush(); },
  retour() { if (document.activeElement === url && over !== 'tabs') url.blur(); if (findOn) return closeFind(); if (over) return setOver(null); if (panel) return openPanel(null); const t = cur(); if (t?.back) return cmd('onglet.aller', { id: t.id, d: -1 }); if (t && !t.url.startsWith(HOME)) return go(HOME); cmd('quitter'); },
});
function insets({ top, bottom, clavier }) { document.body.classList.toggle('kb', !!clavier); const r = document.documentElement.style; r.setProperty('--t', top + 'px'); r.setProperty('--b', bottom + 'px'); measure(); }
const measure = () => { const r = $('#bar').getBoundingClientRect(), n = $('#nav').getBoundingClientRect(); cmd('cadre', { top: Math.round(r.bottom), bottom: Math.round(innerHeight - n.top) }); };

/* ───────── Affichage ───────── */
const TOOL = { coran: 'coran', priere: 'priere', qibla: 'qibla', tasbih: 'tasbih', invocations: 'invocations', reglages: 'reglages', bibliotheque: 'star', bloque: 'shield', erreur: 'warn' };
const shown = u => { if (!u || u.startsWith(HOME)) return ''; const m = /^qibla:\/\/(bloque|erreur)\/\?/.exec(u); if (m) return new URL(u.replace('qibla:', 'https:')).searchParams.get('u') || ''; if (isQibla(u)) return u.replace(/\/(\?.*)?$/, ''); try { return new URL(u).host.replace(/^www\./, ''); } catch { return u; } };
const full = u => /^https?:/.test(u) ? u : shown(u), glyph = t => isQibla(t.url) ? icon(TOOL[/^qibla:\/\/(\w+)/.exec(t.url)?.[1]] || 'home') : t.icon ? h('img', { src: t.icon, alt: '' }) : icon('globe');
let url;
function render() {
  const t = cur(); if (!t) return; const web = /^https?:/.test(t.url), s = $('#sec');
  s.className = t.priv ? 'priv' : t.url.startsWith('http:') ? 'warn' : ''; s.replaceChildren(t.priv ? 'Privé' : icon(!web ? 'search' : t.url.startsWith('https:') ? 'lock' : 'warn'));
  if (document.activeElement !== url) url.value = panel ? '' : shown(t.url);
  $('#reload').replaceChildren(icon(t.loading ? 'stop' : 'reload')); $('#reload').hidden = !web || over === 'sug'; $('#prog').style.width = t.loading && web ? Math.max(8, t.progress) + '%' : 0;
  $('#back').disabled = !t.back && !panel && !over; $('#tabs .n').textContent = tabs.length; $('#coran').setAttribute('aria-pressed', panel === 'coran'); $('#tabs').setAttribute('aria-pressed', over === 'tabs'); $('#menu').setAttribute('aria-pressed', over === 'menu'); $('#home').setAttribute('aria-pressed', !panel && !over && t.url.startsWith(HOME));
}
function clock() { const p = core.snap(), l = p.next.at - Date.now(); $('#next b').textContent = `${core.payload().names[p.next.key]} ${p.next.time}`; $('#next span').textContent = l > 0 ? 'dans ' + left(l, true) : 'maintenant'; $('#next').classList.toggle('soon', l < 10 * 60000); }
function setOver(v, kids) { over = v; $('#over').hidden = !v; if (kids) $('#over').replaceChildren(...kids.flat(9).filter(Boolean)); if (v) $('#over').scrollTop = 0; cmd('voile', { on: !!v }); render(); }
const item = (ic, title, f, sub, extra) => h('button.i', { onclick: f }, icon(ic), h('div', {}, h('b', {}, title), sub && h('small', {}, sub)), extra);
function openTabs() {
  setOver('tabs', [h('div.row', {}, h('button.btn.main', { onclick: () => open() }, icon('plus'), 'Nouvel onglet'), h('button.btn', { onclick: () => open(HOME, { priv: true }) }, 'Onglet privé')),
    h('div.ts', {}, tabs.map(t => h('div.tw', {}, h('button.t' + (t.id === active ? '.on' : ''), { onclick: () => show(t.id) }, glyph(t), h('b', {}, t.title || shown(t.url)), h('small', {}, t.priv ? 'Privé' : shown(t.url))), h('button.ib.x', { 'aria-label': 'Fermer ' + t.title, onclick: () => close(t.id, true) }, icon('close'))))),
    closed.length ? h('div', { style: 'margin-top:14px' }, item('reload', 'Rouvrir le dernier onglet fermé', () => open(closed.pop()))) : null]);
}
function openMenu() {
  const t = cur(), web = /^https?:/.test(t.url) && !panel, m = db.bookmarks.data.some(b => b.url === t.url), tool = (p, n) => h('button', { onclick: () => { panel === p ? setOver(null) : openPanel(p); } }, icon(p), n);
  setOver('menu', [h('div.tools', {}, tool('priere', 'Prière'), tool('qibla', 'Qibla'), tool('tasbih', 'Tasbih'), tool('invocations', 'Douas')),
    web && t.fwd && item('fwd', 'Page suivante', () => { setOver(null); cmd('onglet.aller', { id: t.id, d: 1 }); }), web && item('star', m ? 'Retirer des favoris' : 'Ajouter aux favoris', () => { toast(core.toggleBookmark(t) ? 'Ajouté aux favoris' : 'Retiré des favoris'); setOver(null); }), web && item('search', 'Rechercher dans la page', openFind),
    web && item('tab', 'Partager', () => { setOver(null); cmd('partager', { url: t.url, title: t.title }); }), web && item('globe', t.desk ? 'Afficher la version mobile' : 'Afficher la version ordinateur', () => { t.desk = !t.desk; setOver(null); cmd('onglet.ordinateur', { id: t.id, on: t.desk }); }), web && h('div.sep'),
    item('list', 'Favoris, historique et téléchargements', () => go('qibla://bibliotheque/')), item('reglages', 'Réglages', () => go('qibla://reglages/'))]);
}
function openFind() { findOn = true; setOver(null); $('#find').hidden = false; const i = $('#find input'); i.value = ''; $('#cnt').textContent = ''; i.focus(); cmd('clavier'); }
function closeFind() { findOn = false; $('#find').hidden = true; $('#find input').blur(); cmd('onglet.chercher', { id: active, text: '' }); }
function suggest() {
  const v = url.value, t = cur(), typed = v.trim(); $('#clear').hidden = !v;
  const list = typed ? O.suggest(v, { engine: S().engine, history: t.priv ? [] : db.history.data, bookmarks: db.bookmarks.data }) : (t.priv ? [] : db.history.data.slice(0, 6)).map(x => ({ kind: 'history', title: x.title, sub: x.url, url: x.url }));
  const K = { search: 'search', url: 'globe', quran: 'coran', page: 'home', bookmark: 'star', history: 'clock' }, web = /^https?:/.test(t.url);
  setOver('sug', [!typed && web && item('copy', 'Copier l’adresse', () => { cmd('copier', { text: t.url }); url.blur(); setOver(null); toast('Adresse copiée'); }, t.url), list.map(x => item(K[x.kind], x.title, () => { url.blur(); go(x.url); }, x.sub, x.ar && h('span.ar', { lang: 'ar' }, x.ar)))]);
}

/* ───────── Démarrage ───────── */
(async () => {
  const init = await ask('charger'); caps = init.caps; for (const k in files) db[k] = store(k, init.files[files[k]]);
  core = createCore({ db, cities, hash, hooks: { emit, look: l => { emit('look', l); cmd('ciel', l); }, schedule, filter: () => pushFilter(), prayerTime: () => emit('prayer', core.payload()) } });
  await core.init(); await load('/assets/common.js'); url = $('#url');
  pushFilter(); insets(init.insets); core.prayerChanged(); db.settings.save();
  addEventListener('resize', measure);
  const go2 = (id, f) => ($(id).onclick = f);
  go2('#back', () => over ? setOver(null) : panel ? openPanel(null) : cmd('onglet.aller', { id: active, d: -1 })); go2('#home', () => { if (panel) openPanel(null); cur().url.startsWith(HOME) ? setOver(null) : go(HOME); }); go2('#coran', () => over ? (panel === 'coran' ? setOver(null) : openPanel('coran')) : openPanel('coran'));
  go2('#tabs', () => over === 'tabs' ? setOver(null) : openTabs()); go2('#menu', () => over === 'menu' ? setOver(null) : openMenu()); go2('#next', () => panel === 'priere' && over ? setOver(null) : openPanel('priere')); go2('#reload', () => { const t = cur(); cmd(t.loading ? 'onglet.arreter' : 'onglet.recharger', { id: t.id }); });
  url.onfocus = () => { url.value = panel ? '' : full(cur().url); document.body.classList.add('typing'); setTimeout(() => { if (document.activeElement === url) url.select(); }, 30); suggest(); }; url.oninput = suggest;
  url.onblur = () => { document.body.classList.remove('typing'); $('#clear').hidden = true; render(); }; $('#clear').onpointerdown = e => { e.preventDefault(); url.value = ''; suggest(); };
  $('#omni').onsubmit = e => { e.preventDefault(); const v = url.value; url.blur(); const u = O.resolve(v, S().engine); u ? go(u) : setOver(null); };
  const fi = $('#find input'), find = back => cmd('onglet.chercher', { id: active, text: fi.value, back }); fi.oninput = () => find(null); fi.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); find(false); } }; go2('#fp', () => find(true)); go2('#fn', () => find(false)); go2('#fx', closeFind);
  const old = S().restore ? S().session.filter(x => /^(https?|qibla):/.test(x.url)) : []; for (const x of old) open(x.url, { title: x.title, bg: true, lazy: true });
  if (init.url) open(init.url); else if (old.length && !init.plantage) show(tabs[Math.max(0, old.findIndex(x => x.on))].id); else open();
  clock(); setInterval(clock, 1000); setInterval(() => core.tick(), 5000); on('prayer', clock); cmd('pret');
})();
