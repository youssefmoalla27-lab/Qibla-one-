const test = require('node:test'), assert = require('node:assert');
const P = require('../src/prayer'), F = require('../src/filter'), O = require('../src/omnibox');
const paris = { lat: 48.8534, lng: 2.3488, tz: 'Europe/Paris', name: 'Paris', cc: 'FR' };
const s = o => ({ city: paris, method: 'fr12', madhab: 'shafi', offsets: {}, ...o });
const min = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

test('ordre des prières toute l’année, plusieurs latitudes et méthodes', () => {
  for (const [lat, lng, tz] of [[48.85, 2.35, 'Europe/Paris'], [36.8, 10.18, 'Africa/Tunis'], [21.42, 39.83, 'Asia/Riyadh'], [59.91, 10.75, 'Europe/Oslo'], [-33.87, 151.2, 'Australia/Sydney']])
    for (const method of Object.keys(P.METHODS)) for (let m = 1; m <= 12; m++) for (const d of [1, 21]) {
      const t = P.dayTimes(s({ city: { lat, lng, tz }, method }), 2027, m, d), v = P.PRAYERS.map(k => t[k]);
      assert(v.every(Boolean), `${lat} ${method} ${m}/${d} ${v}`);
      for (let i = 1; i < 6; i++) assert(v[i] > v[i - 1], `${lat} ${method} ${m}/${d} ${P.PRAYERS[i]}`);
    }
});
test('angles solaires cohérents avec la méthode', () => {
  for (const m of [1, 6, 9]) {
    const t = P.dayTimes(s(), 2027, m, 21);
    assert(Math.abs(P.sun(t.fajr, paris.lat, paris.lng).alt + 12) < 0.4);
    assert(Math.abs(P.sun(t.isha, paris.lat, paris.lng).alt + 12) < 0.4);
    assert(Math.abs(P.sun(t.maghrib, paris.lat, paris.lng).alt + 0.83) < 0.4);
    assert(Math.abs(P.sun(t.dhuhr, paris.lat, paris.lng).az - 180) < 2);
  }
});
test('décalages, école hanafite, fuseau', () => {
  const now = Date.UTC(2026, 11, 28, 12), a = P.snapshot(s(), now), b = P.snapshot(s({ offsets: { asr: 5 } }), now), h = P.snapshot(s({ madhab: 'hanafi' }), now);
  assert.equal(min(b.times.asr) - min(a.times.asr), 5); assert(min(h.times.asr) > min(a.times.asr));
  assert.equal(a.dayKey, '2026-12-28');
  const syd = P.snapshot(s({ city: { lat: -33.87, lng: 151.2, tz: 'Australia/Sydney' } }), Date.UTC(2026, 11, 28, 20));
  assert.equal(syd.dayKey, '2026-12-29'); assert(min(syd.times.sunrise) > 5 * 60 && min(syd.times.sunrise) < 6.5 * 60);
});
test('prochaine prière à travers la journée et minuit', () => {
  const t = P.dayTimes(s(), 2026, 12, 28);
  assert.equal(P.snapshot(s(), t.sunrise + 1000).next.key, 'dhuhr'); assert.equal(P.snapshot(s(), t.sunrise + 1000).phase, 'matin');
  assert.equal(P.snapshot(s(), t.isha + 1000).next.key, 'fajr'); assert.equal(P.snapshot(s(), t.isha + 6 * 3600e3).next.key, 'fajr');
  assert.equal(P.snapshot(s(), t.asr).current.key, 'asr');
});
test('date hégirienne', () => {
  assert.equal(P.hijri(2024, 3, 11).text, '1er Ramadan 1445'); assert.equal(P.hijri(2024, 4, 10).text, '1er Chawwal 1445');
  assert.equal(P.hijri(2024, 3, 11, 1).d, 2);
  const e = P.upcoming(2026, 12, 28, 0); assert(e.some(x => x.name === 'Début du Ramadan'));
});
test('qibla', () => {
  const q = P.qibla(paris); assert(Math.abs(q.bearing - 119) < 1.5, q.bearing); assert(q.km > 4400 && q.km < 4600);
  const z = P.qiblaSun(s(), P.dayTimes(s(), 2026, 12, 28).dhuhr); if (z.facing) assert(Math.abs(P.sun(z.facing.at, paris.lat, paris.lng).az - q.bearing) < 1);
});
test('filtre', () => {
  const f = { adult: true, gambling: true, ads: true, allow: ['pmu.fr'], block: ['exemple.com'] };
  assert.equal(F.check('fr.pornhub.com', f), 'adult'); assert.equal(F.check('www.winamax.fr', f), 'gambling'); assert.equal(F.check('www.pmu.fr', f), null);
  assert.equal(F.check('a.exemple.com', f), 'custom'); assert.equal(F.check('notexemple.com', f), null);
  for (const h of ['www.google.com', 'fr.wikipedia.org', 'www.essex.ac.uk', 'github.com', 'www.youtube.com', 'www.lemonde.fr', 'mp3quran.net', 'www.ameli.fr', 'www.leboncoin.fr']) assert.equal(F.check(h, f), null, h);
  assert.equal(F.check('doubleclick.net', { ads: true }), 'ads'); assert.equal(F.check('fr.pornhub.com', {}), null);
  assert.match(F.safeSearch('https://www.google.fr/search?q=a&safe=off'), /safe=active/); assert.equal(F.safeSearch('https://www.google.fr/search?q=a&safe=active'), null);
  assert.match(F.safeSearch('https://duckduckgo.com/?q=a'), /kp=1/); assert.equal(F.safeSearch('https://exemple.com/search?q=a'), null);
  assert.equal(F.cleanHost('https://www.Test.com/a'), 'test.com');
});
test('barre d’adresse', () => {
  const r = x => O.resolve(x, 'google');
  assert.equal(r('github.com/a'), 'https://github.com/a'); assert.equal(r('localhost:3000'), 'http://localhost:3000/'); assert.equal(r('192.168.1.1'), 'http://192.168.1.1/');
  assert.equal(r('2:255'), 'qibla://coran/?s=2&v=255'); assert.equal(r('coran 36'), 'qibla://coran/?s=36'); assert.match(r('2:999'), /google/);
  assert.match(r('recette couscous'), /search\?q=recette%20couscous/); assert.match(r('javascript:alert(1)'), /google/); assert.match(r('mariam'), /google/);
  for (const [q, id] of [['yassine', 36], ['ya sin', 36], ['al baqara', 2], ['kahf', 18], ['ar rahman', 55], ['maryam', 19], ['mulk', 67], ['yusuf', 12], ['youssouf', 12], ['ikhlas', 112]]) assert.equal(O.quranTarget(q)?.s.id, id, q);
  assert.equal(O.suggest('kahf 10', { engine: 'google', history: [], bookmarks: [] })[1].url, 'qibla://coran/?s=18&v=10');
});
test('Coran complet', () => {
  const q = require('../src/data/quran.json'); assert.equal(q.length, 114); assert.equal(q.reduce((n, x) => n + x.v.length, 0), 6236); assert(q.every(x => x.v.every(v => v[0] && v[1])));
});
