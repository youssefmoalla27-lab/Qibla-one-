// Horaires de prière, date hégirienne, qibla et position du soleil. Tout est calculé hors ligne.
const adhan = require('adhan');

const PRAYERS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const FARD = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

const custom = (f, i) => () => new adhan.CalculationParameters('Other', f, i);
const M = adhan.CalculationMethod;
const METHODS = {
  fr12: ['France, angle 12° (Musulmans de France, ex-UOIF)', custom(12, 12)],
  fr15: ['Angle 15° / 15°', custom(15, 15)],
  fr18: ['Angle 18° / 18°', custom(18, 18)],
  mwl: ['Ligue islamique mondiale (18° / 17°)', M.MuslimWorldLeague],
  morocco: ['Maroc (19° / 17°)', custom(19, 17)],
  algeria: ['Algérie (18° / 17°)', custom(18, 17)],
  tunisia: ['Tunisie (18° / 18°)', custom(18, 18)],
  egypt: ['Égypte (19,5° / 17,5°)', M.Egyptian],
  ummalqura: ['Umm al-Qura, Arabie saoudite', M.UmmAlQura],
  dubai: ['Émirats arabes unis', M.Dubai],
  qatar: ['Qatar', M.Qatar],
  kuwait: ['Koweït', M.Kuwait],
  turkey: ['Turquie (Diyanet)', M.Turkey],
  karachi: ['Karachi (18° / 18°)', M.Karachi],
  singapore: ['Singapour, Malaisie, Indonésie', M.Singapore],
  isna: ['Amérique du Nord (ISNA)', M.NorthAmerica],
  moonsighting: ['Moonsighting Committee', M.MoonsightingCommittee],
};
const BY_COUNTRY = { FR: 'fr12', MA: 'morocco', EH: 'morocco', DZ: 'algeria', TN: 'tunisia', EG: 'egypt', SD: 'egypt', LY: 'egypt', SY: 'egypt', SA: 'ummalqura', YE: 'ummalqura', AE: 'dubai', QA: 'qatar', KW: 'kuwait', TR: 'turkey', PK: 'karachi', IN: 'karachi', BD: 'karachi', AF: 'karachi', SG: 'singapore', MY: 'singapore', ID: 'singapore', US: 'isna', CA: 'isna', GB: 'moonsighting' };
const methodFor = cc => BY_COUNTRY[cc] || 'mwl';

function params(s) {
  const p = (METHODS[s.method] || METHODS.mwl)[1]();
  p.madhab = s.madhab === 'hanafi' ? adhan.Madhab.Hanafi : adhan.Madhab.Shafi;
  // Si le soleil n'atteint pas l'angle demandé certaines nuits d'été, on répartit la nuit
  // proportionnellement à l'angle ; sinon l'angle réel est respecté toute l'année.
  const deepest = 90 - Math.abs(s.city.lat) - 23.45;
  p.highLatitudeRule = Math.max(p.fajrAngle, p.ishaAngle || 0) < deepest
    ? adhan.HighLatitudeRule.MiddleOfTheNight : adhan.HighLatitudeRule.TwilightAngle;
  for (const k of PRAYERS) p.adjustments[k] = Math.trunc(Number(s.offsets?.[k]) || 0);
  return p;
}

// Année, mois, jour affichés par l'horloge de la ville
function ymd(date, tz) {
  const o = {};
  for (const x of new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(date)) o[x.type] = +x.value;
  return [o.year, o.month, o.day];
}
const hm = (d, tz) => new Intl.DateTimeFormat('fr-FR', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);

function dayTimes(s, y, m, d) {
  const coords = new adhan.Coordinates(s.city.lat, s.city.lng);
  const t = new adhan.PrayerTimes(coords, new Date(y, m - 1, d, 12), params(s));
  const sunnah = new adhan.SunnahTimes(t);
  const ok = v => (v && !isNaN(v) ? +v : null);
  const out = { y, m, d };
  for (const k of PRAYERS) out[k] = ok(t[k]);
  out.midnight = ok(sunnah.middleOfTheNight);
  out.lastThird = ok(sunnah.lastThirdOfTheNight);
  return out;
}

const HIJRI_MONTHS = ['Mouharram', 'Safar', 'Rabi al-awwal', 'Rabi ath-thani', 'Joumada al-oula', 'Joumada ath-thania', 'Rajab', 'Chaabane', 'Ramadan', 'Chawwal', 'Dhou al-qi‘da', 'Dhou al-hijja'];
const hijriFmt = new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' });
// Date civile → date hégirienne (calendrier Umm al-Qura, décalable selon l'observation locale)
function hijri(y, m, d, shift = 0) {
  const o = {};
  for (const x of hijriFmt.formatToParts(new Date(Date.UTC(y, m - 1, d + shift, 12)))) o[x.type] = parseInt(x.value, 10);
  return { d: o.day, m: o.month, y: o.year, month: HIJRI_MONTHS[o.month - 1], text: `${o.day === 1 ? '1er' : o.day} ${HIJRI_MONTHS[o.month - 1]} ${o.year}` };
}

const EVENTS = [[1, 1, 'Nouvel an hégirien'], [1, 10, 'Achoura'], [9, 1, 'Début du Ramadan'], [9, 27, '27e nuit du Ramadan (la veille au soir)'], [10, 1, 'Aïd al-Fitr'], [12, 9, 'Jour d’Arafat'], [12, 10, 'Aïd al-Adha']];
function upcoming(y, m, d, shift, count = 4) {
  const res = [];
  for (let i = 0; i < 400 && res.length < count; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d + i, 12));
    const h = hijri(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate(), shift);
    const ev = EVENTS.find(e => e[0] === h.m && e[1] === h.d);
    if (ev) res.push({ name: ev[2], inDays: i, date: dt.toLocaleDateString('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), hijri: h.text });
  }
  return res;
}

// Position du soleil (approximation NOAA, précise à une fraction de degré)
const rad = Math.PI / 180;
function sun(ms, lat, lng) {
  const n = ms / 86400000 + 2440587.5 - 2451545;
  const L = (280.46 + 0.9856474 * n) % 360, g = (357.528 + 0.9856003 * n) * rad;
  const lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, eps = (23.439 - 4e-7 * n) * rad;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lam)), ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
  const H = (gmst * 15 + lng) * rad - ra, p = lat * rad;
  const alt = Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(p) - Math.sin(p) * Math.cos(H));
  return { alt: alt / rad, az: (az / rad + 360) % 360 };
}

const KAABA = [21.4225241, 39.8261818];
function qibla(city) {
  const b = adhan.Qibla(new adhan.Coordinates(city.lat, city.lng));
  const [f1, f2] = [city.lat * rad, KAABA[0] * rad], dl = (KAABA[1] - city.lng) * rad;
  const a = Math.sin((f2 - f1) / 2) ** 2 + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) ** 2;
  return { bearing: b, km: Math.round(12742 * Math.asin(Math.sqrt(a))) };
}
const angDiff = (a, b) => ((a - b + 540) % 360) - 180;

// Instants du jour où le soleil, ou l'ombre, pointe vers la qibla
function qiblaSun(s, now = Date.now()) {
  const { lat, lng } = s.city, q = qibla(s.city), [y, m, d] = ymd(now, s.city.tz), t = dayTimes(s, y, m, d);
  const find = target => {
    let prev = null;
    for (let x = t.sunrise + 6e5; x <= t.maghrib - 6e5; x += 60000) {
      const df = angDiff(sun(x, lat, lng).az, target);
      if (prev !== null && Math.sign(df) !== Math.sign(prev) && Math.abs(df) < 20) return { at: x, time: hm(x, s.city.tz) };
      prev = df;
    }
    return null;
  };
  const cur = sun(+now, lat, lng);
  return { ...q, sun: cur, up: cur.alt > 0, delta: angDiff(q.bearing, cur.az), facing: find(q.bearing), shadow: find((q.bearing + 180) % 360), time: hm(now, s.city.tz) };
}

// Instantané complet utilisé par l'interface
function snapshot(s, now = Date.now()) {
  const tz = s.city.tz, [y, m, d] = ymd(now, tz), today = dayTimes(s, y, m, d);
  const nx = new Date(y, m - 1, d + 1, 12), pv = new Date(y, m - 1, d - 1, 12);
  const tomorrow = dayTimes(s, nx.getFullYear(), nx.getMonth() + 1, nx.getDate());
  const yesterday = dayTimes(s, pv.getFullYear(), pv.getMonth() + 1, pv.getDate());
  const line = [];
  for (const day of [yesterday, today, tomorrow]) for (const k of PRAYERS) if (day[k]) line.push({ key: k, at: day[k] });
  line.sort((a, b) => a.at - b.at);
  const ni = line.findIndex(p => p.at > now && p.key !== 'sunrise');
  const next = line[ni], past = line.filter(p => p.at <= now), current = past[past.length - 1] || line[0];
  return {
    now: +now, tz, city: s.city, today, tomorrow, next: { ...next, time: hm(next.at, tz) }, current,
    phase: phaseOf(current.key),
    times: Object.fromEntries([...PRAYERS, 'midnight', 'lastThird'].map(k => [k, today[k] ? hm(today[k], tz) : '--:--'])),
    hijri: hijri(y, m, d, s.hijriShift || 0),
    date: new Date(y, m - 1, d, 12).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }),
    dayKey: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
  };
}
const phaseOf = k => ({ fajr: 'aube', sunrise: 'matin', dhuhr: 'zenith', asr: 'apresmidi', maghrib: 'crepuscule', isha: 'nuit' })[k];

// Après Isha, on montre déjà la journée du lendemain
function curve(s, snap) {
  const late = snap.today.isha && snap.now >= snap.today.isha, t = late ? snap.tomorrow : snap.today, H = 3600000;
  const from = (t.fajr || t.sunrise - 1.5 * H) - 1.3 * H, to = (t.isha || t.maghrib + 1.5 * H) + 1.3 * H, pts = [];
  for (let i = 0; i <= 120; i++) { const x = from + (to - from) * i / 120; pts.push([x, sun(x, s.city.lat, s.city.lng).alt]); }
  return { from, to, pts, tomorrow: !!late, marks: PRAYERS.filter(k => t[k]).map(k => ({ key: k, at: t[k], time: hm(t[k], s.city.tz), alt: sun(t[k], s.city.lat, s.city.lng).alt })) };
}

function month(s, y, m) {
  const n = new Date(y, m, 0).getDate(), tz = s.city.tz;
  return Array.from({ length: n }, (_, i) => {
    const t = dayTimes(s, y, m, i + 1), h = hijri(y, m, i + 1, s.hijriShift || 0);
    return { d: i + 1, dow: new Date(y, m - 1, i + 1).toLocaleDateString('fr-FR', { weekday: 'short' }), friday: new Date(y, m - 1, i + 1).getDay() === 5, hijri: `${h.d} ${h.month}`, t: PRAYERS.map(k => t[k] ? hm(t[k], tz) : '--:--') };
  });
}

module.exports = { PRAYERS, FARD, METHODS, methodFor, dayTimes, snapshot, curve, month, hijri, upcoming, qibla, qiblaSun, sun, hm, ymd };
