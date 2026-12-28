// Version Web, pensée pour l'iPhone : chaque page interne tourne dans le navigateur, avec le même cœur que sur PC et Android.
// Les données restent sur l'appareil (localStorage). Les sites s'ouvrent dans Safari ou le navigateur par défaut.
const { createCore, merge, DEFAULTS } = require('../core'), O = require('../omnibox'), VERSION = require('../../package.json').version;
const K = 'qibla-one:', get = k => { try { return JSON.parse(localStorage.getItem(K + k)); } catch { return null; } }, put = (k, v) => { try { localStorage.setItem(K + k, JSON.stringify(v)); } catch {} };
const root = document.documentElement, subs = [], emit = (n, d) => subs.forEach(f => f(n, d));
root.classList.add('mobile', 'web'); const ciel = get('ciel') || { phase: 'nuit', mode: 'dark', frame: '#0d1530' };
function look(l) { root.dataset.phase = l.phase; root.dataset.mode = l.mode; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = l.frame; put('ciel', l); }
look(ciel);
const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), installee = navigator.standalone || matchMedia('(display-mode: standalone)').matches;

const store = (k, empty) => { const v = get(k); const o = { data: Array.isArray(empty) ? v || empty : merge(JSON.parse(JSON.stringify(empty)), v), save: () => put(k, o.data) }; return o; };
const db = { settings: store('reglages', DEFAULTS), history: store('historique', []), bookmarks: store('favoris', []), tracker: store('suivi', {}) };
// Au premier lancement, une courte liste suffit pour deviner la ville ; la liste complète (6 Mo) n'est chargée que pour chercher
let toutes = false, liste; const json = async u => (await fetch(u)).json(), cities = () => toutes ? liste ||= json('data/cities.json') : json('data/villes-fuseaux.json');
const core = createCore({ db, cities, hash: { make: () => { throw new Error('Non disponible'); }, check: () => false }, hooks: { emit, look: l => { look(l); emit('look', l); }, prayerTime: heure, reminder: (t, x) => bandeau(t, x) } }), S = core.S;
let pret = false; const init = core.init().then(() => { toutes = pret = true; db.settings.save(); core.prayerChanged(); });

/* ───────── Sons ───────── */
let ctx, sortie; const reveiller = () => { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume(); };
// iOS n'autorise le son qu'après un premier geste
addEventListener('touchend', reveiller, { once: true, passive: true });
function silence() { sortie?.disconnect(); sortie = null; }
function carillon(volume) {
  silence(); if (!ctx) return; sortie = ctx.createGain(); sortie.gain.value = volume; sortie.connect(ctx.destination); const t0 = ctx.currentTime + .05;
  [392, 523.25, 587.33, 392].forEach((f, i) => [1, 2.01, 3.02].forEach((k, j) => { const o = ctx.createOscillator(), g = ctx.createGain(), t = t0 + i * .9; o.frequency.value = f * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime([.3, .08, .03][j], t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + 2.8 / (j + 1)); o.connect(g).connect(sortie); o.start(t); o.stop(t + 3); }));
}
function heure(key) { const p = core.payload(); emit('prayer', p); if (!S().notify[key]) return; emit('media'); if (S().sound !== 'aucun') carillon(S().volume); bandeau(`C’est l’heure de ${p.names[key]}`, S().city.name); }
function bandeau(titre, texte) { document.querySelector('.bandeau')?.remove(); const b = h('div.bandeau', { role: 'alert' }, h('div', {}, h('b', {}, titre), h('span', {}, texte)), h('button.btn', { onclick: () => { silence(); b.remove(); } }, 'Fermer')); document.body.append(b); }

/* ───────── Boussole ───────── */
let cap = false, vu = false; let ecart = 0;
function orientation(e) {
  let deg; if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) deg = e.webkitCompassHeading; else if (e.absolute && e.alpha != null) deg = 360 - e.alpha; else return;
  vu = true; const a = window.orientation ?? screen.orientation?.angle ?? 0;
  if (cap) emit('cap', { deg: (deg + a + ecart + 720) % 360, ok: !(e.webkitCompassAccuracy < 0 || e.webkitCompassAccuracy > 25) });
}
function ecouter() {
  if (!cap) { cap = true; const c = S().city; try { ecart = require('geomagnetism').model(new Date(), { allowOutOfBoundsModel: true }).point([c.lat, c.lng]).decl; } catch { ecart = 0; } for (const n of ['deviceorientation', 'deviceorientationabsolute']) addEventListener(n, orientation); }
  setTimeout(() => { if (!vu) emit('cap', { deg: null }); }, 3000);
}

/* ───────── Calendrier : seul moyen d'être prévenu sur iPhone quand l'application est fermée ───────── */
function calendrier(jours = 30) {
  const d = t => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ''), esc = t => t.replace(/([,;\\])/g, '\\$1'), avant = S().before, L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Qibla One//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Prières'];
  for (const a of core.alarms(jours).filter(a => a.call)) L.push('BEGIN:VEVENT', `UID:${a.key}-${d(a.at).slice(0, 8)}@qibla-one`, `DTSTAMP:${d(Date.now())}`, `DTSTART:${d(a.at)}`, `DTEND:${d(a.at + 600000)}`, `SUMMARY:${core.payload().names[a.key]}`, `LOCATION:${esc(S().city.name)}`, 'TRANSP:TRANSPARENT', ...[0, ...(avant ? [avant] : [])].flatMap(m => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Prière', `TRIGGER:-PT${m}M`, 'END:VALARM']), 'END:VEVENT');
  return [...L, 'END:VCALENDAR', ''].join('\r\n');
}

/* ───────── Méthodes appelées par les pages ───────── */
const versPage = u => { const m = /^qibla:\/\/(\w+)\/?(.*)$/.exec(u); if (!m) return null; const p = m[1] === 'bibliotheque' ? 'accueil' : m[1]; return (p === 'accueil' ? './' : p + '.html') + m[2]; };
function open(u) { const p = versPage(u); if (p) location.href = p; else if (/^https?:\/\//i.test(u)) window.open(u, '_blank', 'noopener'); else throw new Error('Adresse refusée'); }
const API = {
  open, submit(t) { const u = O.resolve(t, S().engine); if (u) open(u); },
  meta: () => core.meta({ sizes: { adult: 0, gambling: 0, ads: 0 }, version: VERSION, mobile: true, web: true, iOS }),
  async locate() {
    const p = await new Promise((ok, ko) => navigator.geolocation.getCurrentPosition(ok, e => ko(new Error(e.code === 1 ? 'La position n’est pas autorisée. Tapez le nom de votre ville.' : 'Position introuvable. Tapez le nom de votre ville.')), { timeout: 20000, maximumAge: 3600000 }));
    return core.api.setCity(await core.nearest(p.coords.latitude, p.coords.longitude));
  },
  // Safari exige un appui avant de donner accès à la boussole
  compass(on) { if (!on) { cap = false; return; } if (typeof DeviceOrientationEvent === 'undefined') { emit('cap', { deg: null }); return; } if (DeviceOrientationEvent.requestPermission) return 'appui'; ecouter(); },
  async compassAsk() { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') throw new Error('La boussole n’est pas autorisée. Fermez puis rouvrez Qibla One pour choisir à nouveau.'); ecouter(); },
  testSound() { reveiller(); carillon(S().volume); }, stopSound: silence,
  playing(on, title) { if (on && navigator.mediaSession) navigator.mediaSession.metadata = new MediaMetadata({ title, artist: 'Qibla One', artwork: [{ src: 'icones/512.png', sizes: '512x512' }] }); },
  async calendar() { const t = calendrier(); if (navigator.serviceWorker?.controller) { const c = await caches.open('calendrier'); await c.put(new URL('prieres.ics', location.href).href, new Response(t, { headers: { 'content-type': 'text/calendar; charset=utf-8' } })); return 'prieres.ics'; } return URL.createObjectURL(new Blob([t], { type: 'text/calendar' })); },
  installTip: () => installee || get('installation') ? null : iOS ? 'Installez Qibla One : touchez le bouton Partager de Safari, puis « Sur l’écran d’accueil ».' : 'Installez Qibla One : ouvrez le menu du navigateur, puis « Ajouter à l’écran d’accueil ».', installSeen: () => put('installation', 1),
};
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const run = (m, a) => { const f = own(API, m) ? API[m] : own(core.api, m) ? core.api[m] : null; if (!f) throw new Error('Méthode inconnue'); return f(...a); };
// Sans attente quand tout est prêt : Safari n'ouvre une page ou n'accorde la boussole que pendant l'appui
window.qibla = { platform: 'web', on: f => subs.push(f), async call(m, ...a) { try { if (!pret) await init; return { ok: await run(m, a) }; } catch (e) { return { err: e.message }; } } };

document.addEventListener('click', e => { const a = e.target.closest?.('a[href]'); if (!a) return; const u = a.getAttribute('href'); if (/^qibla:/.test(u)) { e.preventDefault(); open(u); } else if (/^https?:/.test(u)) { a.target = '_blank'; a.rel = 'noopener'; } }, true);
addEventListener('storage', e => { if (e.key === K + 'reglages') location.reload(); });
setInterval(() => { if (pret) core.tick(); }, 5000);

/* ───────── Barre du bas ───────── */
document.addEventListener('DOMContentLoaded', () => {
  const ici = document.body.dataset.page, B = [['accueil', 'home', 'Accueil'], ['coran', 'coran', 'Coran'], ['priere', 'priere', 'Prière'], ['qibla', 'qibla', 'Qibla']], P = [['tasbih', 'Tasbih'], ['invocations', 'Invocations'], ['reglages', 'Réglages']];
  const lien = (p, ic, n) => h('a', { href: versPage('qibla://' + p), 'aria-current': p === ici ? 'page' : null }, icon(ic), h('span', {}, n));
  const plus = h('div.plus', { hidden: true }, P.map(([p, n]) => lien(p, p, n))), bp = h('button', { type: 'button', 'aria-expanded': 'false', 'aria-current': P.some(x => x[0] === ici) ? 'page' : null, onclick: () => ouvrir(plus.hidden) }, icon('menu'), h('span', {}, 'Plus')), ouvrir = o => { plus.hidden = !o; bp.setAttribute('aria-expanded', o); };
  document.body.append(plus, h('nav.onglets', { 'aria-label': 'Navigation' }, B.map(x => lien(...x)), bp)); document.addEventListener('click', e => { if (!plus.hidden && !plus.contains(e.target) && !bp.contains(e.target)) ouvrir(false); });
});
if ('serviceWorker' in navigator && /^(https:|http:\/\/(localhost|127\.0\.0\.1))/.test(location.href)) navigator.serviceWorker.register('sw.js').catch(() => {});
