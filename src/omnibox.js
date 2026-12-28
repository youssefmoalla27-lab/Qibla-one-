// Interprétation de la barre d'adresse : adresse, recherche, ou commande (sourate, verset, page interne).
const surahs = require('./data/surahs.json');

const ENGINES = {
  duckduckgo: ['DuckDuckGo', 'https://duckduckgo.com/?q='],
  google: ['Google', 'https://www.google.com/search?q='],
  qwant: ['Qwant', 'https://www.qwant.com/?q='],
  bing: ['Bing', 'https://www.bing.com/search?q='],
  ecosia: ['Ecosia', 'https://www.ecosia.org/search?q='],
};
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9\u0621-\u064a]+/g, ' ').trim();
// « yassine », « ya-sin », « yasin » se rejoignent
const loose = s => norm(s).replace(/^(sourate|surat|surah|sura) /, '').replace(/^(al|an|ar|as|ash|at|az|ad|adh) /, '').replace(/ /g, '').replace(/ou/g, 'u').replace(/(.)\1+/g, '$1').replace(/e$/, '').replace(/ah$/, 'a').replace(/q/g, 'k').replace(/[ei]/g, 'i');

function findSurahs(q) {
  const l = loose(q); if (l.length < 2) return [];
  const f = norm(q);
  return surahs.map(s => {
    const t = loose(s.tr), fr = norm(s.fr);
    return { s, r: t === l ? 0 : t.startsWith(l) && l.length > 2 ? 1 : f.length > 3 && fr.replace(/^(l |le |la |les )/, '').startsWith(f) ? 2 : s.ar.includes(q.trim()) && /[\u0621-\u064a]{2}/.test(q) ? 2 : 9 };
  }).filter(x => x.r < 9).sort((a, b) => a.r - b.r).map(x => x.s);
}

function quranTarget(q) {
  let m = /^(?:coran|quran)?\s*(\d{1,3})\s*[:.]\s*(\d{1,3})$/i.exec(q.trim()) || /^(?:coran|quran|sourate)\s+(\d{1,3})()$/i.exec(q.trim());
  if (m) { const s = surahs[+m[1] - 1], v = m[2] ? +m[2] : 0; return s && v <= s.n ? { s, v } : null; }
  m = /^(.*?)(?:\s+(\d{1,3}))?$/.exec(q.trim());
  const s = findSurahs(m[1])[0], v = +(m[2] || 0);
  return s && v <= s.n ? { s, v } : null;
}
const quranUrl = t => `qibla://coran/?s=${t.s.id}${t.v ? '&v=' + t.v : ''}`;

// Testé sur le texte tapé : l'analyseur d'URL transforme « 2 » en 0.0.0.2
const LOCAL = /^(localhost|\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:]+\])(:\d+)?([/?#]|$)/i;
function toUrl(input) {
  const t = input.trim();
  if (/^qibla:\/\/[a-z]+(\/|$)/i.test(t)) return t;
  if (/^(https?|file):\/\//i.test(t)) { try { return new URL(t).href; } catch { return null; } }
  if (/\s/.test(t) || !t) return null;
  try {
    if (LOCAL.test(t)) return new URL('http://' + t).href;
    const u = new URL('https://' + t);
    if (/^[^/?#:]+\.[a-z\u0080-\uffff]{2,}(:\d+)?([/?#]|$)/i.test(t)) return u.href;
  } catch {}
  return null;
}
const search = (q, engine) => (ENGINES[engine] || ENGINES.duckduckgo)[1] + encodeURIComponent(q.trim());
// « 2:255 » et « coran 36 » ouvrent le Coran directement ; un simple nom de sourate reste une suggestion
function resolve(input, engine) {
  const t = input.trim(); if (!t) return null;
  const url = toUrl(t); if (url) return url;
  if (/^((coran|quran)\s*)?\d{1,3}\s*:\s*\d{1,3}$|^(coran|quran|sourate)\s+/i.test(t)) {
    const q = quranTarget(t.replace(/^(coran|quran)\s+(?=\D)/i, '')); if (q) return quranUrl(q);
  }
  return search(t, engine);
}

const INTERNAL = [['Coran', 'qibla://coran/', 'coran quran mushaf'], ['Horaires de prière', 'qibla://priere/', 'priere salat horaires adhan'], ['Qibla', 'qibla://qibla/', 'qibla direction kaaba'], ['Tasbih', 'qibla://tasbih/', 'tasbih dhikr compteur'], ['Invocations', 'qibla://invocations/', 'invocations doua dua'], ['Réglages', 'qibla://reglages/', 'reglages parametres options filtre'], ['Historique', 'qibla://bibliotheque/', 'historique favoris telechargements']];

function suggest(input, { engine, history, bookmarks }) {
  const t = input.trim(); if (!t) return [];
  const out = [], seen = new Set(), add = x => { if (!seen.has(x.url)) { seen.add(x.url); out.push(x); } };
  const direct = resolve(t, engine), isSearch = !toUrl(t) && !direct.startsWith('qibla:');
  add(isSearch ? { kind: 'search', title: t, sub: 'Rechercher avec ' + (ENGINES[engine] || ENGINES.duckduckgo)[0], url: direct } : direct.startsWith('qibla://coran') ? quranItem(t) : { kind: 'url', title: t, sub: 'Ouvrir', url: direct });
  const q = quranTarget(t); if (q) add(quranItem(t));
  const n = norm(t);
  if (n.length > 2) for (const [title, url, keys] of INTERNAL) if (keys.split(' ').some(k => k.startsWith(n))) add({ kind: 'page', title, sub: 'Qibla One', url });
  const words = n.split(' ').filter(Boolean), hit = x => { const h = norm((x.title || '') + ' ' + x.url); return words.length && words.every(w => h.includes(w)); };
  for (const b of bookmarks) if (out.length < 5 && hit(b)) add({ kind: 'bookmark', title: b.title || b.url, sub: b.url, url: b.url });
  for (const h of history) { if (out.length >= 8) break; if (hit(h)) add({ kind: 'history', title: h.title || h.url, sub: h.url, url: h.url }); }
  return out;
  function quranItem(x) {
    const k = quranTarget(x.replace(/^(coran|quran)\s+(?=\D)/i, ''));
    return k ? { kind: 'quran', title: `Sourate ${k.s.id}, ${k.s.tr}${k.v ? ', verset ' + k.v : ''}`, sub: k.s.fr, ar: k.s.ar, url: quranUrl(k) } : { kind: 'url', title: x, sub: 'Ouvrir', url: direct };
  }
}
module.exports = { ENGINES, toUrl, resolve, suggest, quranTarget, findSurahs };
