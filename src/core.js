// Cœur commun au PC et au téléphone : réglages, horaires, suivi, favoris, historique.
// Chaque plateforme fournit son stockage (db), ses villes, son hachage et ses réactions (hooks).
const P = require('./prayer'), O = require('./omnibox'), { cleanHost } = require('./filter-rules');

const NAMES = { fajr: 'Fajr', sunrise: 'Lever du soleil', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };
const FRAME = { nuit: '#0d1530', aube: '#1f2d58', matin: '#cbe1ec', zenith: '#b9d9eb', apresmidi: '#e0dcc8', crepuscule: '#2e2350' };
const DEFAULTS = {
  city: null, cityGuessed: true, method: null, madhab: 'shafi', offsets: {}, hijriShift: 0,
  notify: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true }, before: 0, sound: 'carillon', adhanFile: null, volume: 0.8, pauseMedia: true,
  theme: 'ciel', engine: 'duckduckgo', restore: true,
  filter: { adult: true, gambling: true, ads: true, safe: true, dns: false, block: [], allow: [] }, pin: null, perms: {},
  shortcuts: [{ title: 'Wikipédia', url: 'https://fr.wikipedia.org/' }, { title: 'MP3 Quran', url: 'https://www.mp3quran.net/fr' }, { title: 'YouTube', url: 'https://www.youtube.com/' }, { title: 'OpenStreetMap', url: 'https://www.openstreetmap.org/' }],
  quran: { s: 1, v: 1, size: 34, fr: true, reciter: 123, marks: [] }, tasbih: { count: 0, total: 0, mode: 'priere' }, session: [], bounds: null,
};
const SETTABLE = new Set(['method', 'madhab', 'offsets', 'hijriShift', 'notify', 'before', 'sound', 'volume', 'pauseMedia', 'theme', 'engine', 'restore', 'shortcuts', 'quran', 'tasbih']);
const PRAYER_KEYS = ['method', 'madhab', 'offsets', 'hijriShift'];

const plain = v => v && typeof v === 'object' && !Array.isArray(v);
function merge(base, patch) {
  for (const [k, v] of Object.entries(patch || {})) {
    if (k === '__proto__' || k === 'constructor') continue;
    base[k] = plain(v) && plain(base[k]) ? merge(base[k], v) : v;
  }
  return base;
}
const cityObj = ([name, cc, lat, lng, tz]) => ({ name, cc, lat, lng, tz });
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
const ALIAS = { 'la mecque': 'mecca', mecque: 'mecca', medine: 'medina', londres: 'london', bruxelles: 'brussels', alger: 'algiers', 'le caire': 'cairo', marrakech: 'marrakesh', tanger: 'tangier', anvers: 'antwerpen' };

function createCore({ db, cities, hash, hooks }) {
  const S = () => db.settings.data;
  let snap, lastTick = Date.now(), lastPhase = null, unlockedUntil = 0, pinFails = 0, pinWait = 0;
  const isUnlocked = () => !S().pin || Date.now() < unlockedUntil;
  const needUnlock = () => { if (!isUnlocked()) throw new Error('VERROU'); };
  const publicSettings = () => { const { pin, session: _s, perms: _p, bounds: _b, ...r } = S(); return { ...r, hasPin: !!pin, unlocked: isUnlocked() }; };
  const refresh = () => (snap = P.snapshot(S()));
  const payload = () => ({ ...snap, names: NAMES, done: db.tracker.data[snap.dayKey] || {} });
  const today = () => P.ymd(Date.now(), S().city.tz);
  function look() {
    const t = S().theme, phase = t === 'clair' ? 'matin' : t === 'sombre' ? 'nuit' : snap.phase;
    return { phase, mode: ['nuit', 'aube', 'crepuscule'].includes(phase) ? 'dark' : 'light', frame: FRAME[phase] };
  }
  // Après tout changement qui touche aux horaires
  function prayerChanged() { refresh(); lastPhase = snap.phase; hooks.emit('prayer', payload()); hooks.look(look()); hooks.schedule?.(); }

  async function init() {
    if (!S().city) {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, list = await cities();
      S().city = cityObj(list.find(c => c[4] === tz) || list.find(c => c[0] === 'Paris' && c[1] === 'FR')); S().cityGuessed = true;
    }
    if (!S().method) S().method = P.methodFor(S().city.cc);
    refresh(); lastPhase = snap.phase;
  }
  // Appelé régulièrement : signale l'heure de prière, le rappel et le changement de ciel
  function tick(now = Date.now()) {
    const prev = snap; refresh();
    if (now - lastTick < 5 * 60000) {
      if (prev.next.at > lastTick && prev.next.at <= now) hooks.prayerTime?.(prev.next.key);
      const b = S().before * 60000, n = snap.next;
      if (b && n.at - b > lastTick && n.at - b <= now && S().notify[n.key]) hooks.reminder?.(`${NAMES[n.key]} dans ${S().before} minutes`, `Prière à ${n.time}, ${S().city.name}`);
    }
    lastTick = now;
    if (snap.phase !== lastPhase || prev.dayKey !== snap.dayKey) prayerChanged();
  }
  // Prochaines alertes, pour les plateformes qui doivent les programmer à l'avance
  function alarms(days = 60) {
    const out = [], [y, m, d] = today(), { notify, before, city } = S();
    for (let i = 0; i < days; i++) {
      const x = new Date(y, m - 1, d + i, 12), t = P.dayTimes(S(), x.getFullYear(), x.getMonth() + 1, x.getDate());
      for (const k of P.FARD) if (notify[k] && t[k]) {
        const time = P.hm(t[k], city.tz);
        if (before) out.push({ at: t[k] - before * 60000, key: k, call: false, title: `${NAMES[k]} dans ${before} minutes`, text: `Prière à ${time}, ${city.name}` });
        out.push({ at: t[k], key: k, call: true, title: `C’est l’heure de ${NAMES[k]}`, text: `${time}, ${city.name}` });
      }
    }
    return out.filter(a => a.at > Date.now()).sort((a, b) => a.at - b.at);
  }
  function visit(url, title) {
    if (!/^https?:/.test(url)) return;
    const h = db.history.data, i = h.findIndex(x => x.url === url), old = i >= 0 ? h.splice(i, 1)[0] : null;
    h.unshift({ url, title: title || old?.title || url, at: Date.now() }); if (h.length > 5000) h.length = 5000; db.history.save();
  }
  function retitle(url, title) { const h = db.history.data.find(x => x.url === url); if (h && title) { h.title = title; db.history.save(); } }
  function toggleBookmark(t) {
    if (!t || !/^https?:/.test(t.url)) return false;
    const i = db.bookmarks.data.findIndex(b => b.url === t.url);
    i >= 0 ? db.bookmarks.data.splice(i, 1) : db.bookmarks.data.unshift({ url: t.url, title: t.title, at: Date.now() });
    db.bookmarks.save(); hooks.emit('library'); return i < 0;
  }
  const changed = () => { db.settings.save(); hooks.emit('settings', publicSettings()); return publicSettings(); };

  const api = {
    settings: publicSettings,
    set(patch) {
      for (const k of Object.keys(patch)) if (!SETTABLE.has(k)) throw new Error('Réglage inconnu : ' + k);
      if (patch.method && !P.METHODS[patch.method]) throw new Error('Méthode inconnue');
      merge(S(), patch);
      if (PRAYER_KEYS.some(k => k in patch)) prayerChanged(); else { if (patch.theme) hooks.look(look()); if (patch.notify || 'before' in patch || patch.sound) hooks.schedule?.(); }
      return changed();
    },
    setFilter(patch) {
      needUnlock(); const f = S().filter;
      for (const k of ['adult', 'gambling', 'ads', 'safe', 'dns']) if (typeof patch[k] === 'boolean') f[k] = patch[k];
      for (const k of ['block', 'allow']) if (Array.isArray(patch[k])) f[k] = [...new Set(patch[k].map(cleanHost).filter(h => h.includes('.')))];
      hooks.filter?.(patch); return changed();
    },
    async setPin(pin) {
      needUnlock(); if (pin && !/^\d{4,12}$/.test(pin)) throw new Error('Le code doit contenir 4 à 12 chiffres.');
      S().pin = pin ? await hash.make(pin) : null; unlockedUntil = 0; db.settings.save(); return publicSettings();
    },
    async unlock(pin) {
      if (Date.now() < pinWait) throw new Error(`Trop d’essais. Réessayez dans ${Math.ceil((pinWait - Date.now()) / 1000)} s.`);
      if (!S().pin) return true;
      if (!await hash.check(String(pin), S().pin)) { if (++pinFails >= 5) { pinWait = Date.now() + 60000; pinFails = 0; } throw new Error('Code incorrect.'); }
      pinFails = 0; unlockedUntil = Date.now() + 5 * 60000; return true;
    },
    lock() { unlockedUntil = 0; return publicSettings(); },
    async cities(q) {
      const n = fold(q || '').replace(/^st /, 'saint '); if (n.length < 2) return [];
      const k = ALIAS[n] || n, a = [], b = [], dn = new Intl.DisplayNames('fr', { type: 'region' });
      for (const c of await cities()) { const x = fold(c[0]); if (x.startsWith(k)) (x === k ? a : b).push(c); if (b.length > 40) break; }
      return [...a, ...b].slice(0, 8).map(c => ({ ...cityObj(c), country: dn.of(c[1]) }));
    },
    setCity(c) {
      const lat = +c.lat, lng = +c.lng; if (!(Math.abs(lat) <= 66) || !(Math.abs(lng) <= 180)) throw new Error('Coordonnées non prises en charge.');
      new Intl.DateTimeFormat('fr', { timeZone: c.tz }); const moved = c.cc !== S().city.cc;
      S().city = { name: String(c.name).slice(0, 80), cc: c.cc, lat, lng, tz: c.tz }; S().cityGuessed = false; if (moved) S().method = P.methodFor(c.cc);
      prayerChanged(); return changed();
    },
    prayer: payload, curve: () => P.curve(S(), snap), month: (y, m) => P.month(S(), y, m), qibla: () => ({ ...P.qiblaSun(S()), city: S().city }),
    events: () => P.upcoming(...today(), S().hijriShift),
    done(key, val, day) {
      const k = day || snap.dayKey; if (!P.FARD.includes(key) || !/^\d{4}-\d\d-\d\d$/.test(k)) return;
      const o = db.tracker.data[k] ||= {}; if (val) o[key] = 1; else delete o[key];
      db.tracker.save(); hooks.done?.(key, val); hooks.emit('prayer', payload());
    },
    week: () => { const [y, m, d] = today(); return Array.from({ length: 7 }, (_, i) => { const x = new Date(Date.UTC(y, m - 1, d - 6 + i, 12)), k = x.toISOString().slice(0, 10); return { key: k, label: x.toLocaleDateString('fr-FR', { timeZone: 'UTC', weekday: 'short' }), day: x.getUTCDate(), done: db.tracker.data[k] || {} }; }); },
    removeHistory(url) { db.history.data = url ? db.history.data.filter(h => h.url !== url) : []; db.history.save(); },
    removeBookmark(url) { db.bookmarks.data = db.bookmarks.data.filter(b => b.url !== url); db.bookmarks.save(); hooks.emit('library'); },
  };
  // Ville la plus proche d'une position GPS ; on garde les coordonnées exactes
  async function nearest(lat, lng) {
    let best, bd = 1e9; const c = Math.cos(lat * Math.PI / 180);
    for (const x of await cities()) { const d = (x[2] - lat) ** 2 + ((x[3] - lng) * c) ** 2; if (d < bd) { bd = d; best = x; } }
    return { ...cityObj(best), lat: +lat.toFixed(3), lng: +lng.toFixed(3) };
  }
  const meta = extra => ({ methods: Object.entries(P.METHODS).map(([id, [name]]) => ({ id, name })), engines: Object.entries(O.ENGINES).map(([id, [name]]) => ({ id, name })), ...extra });
  return { S, init, tick, look, alarms, visit, retitle, toggleBookmark, nearest, meta, api, needUnlock, publicSettings, payload, prayerChanged, snap: () => snap };
}
module.exports = { createCore, merge, DEFAULTS, NAMES, FRAME };
