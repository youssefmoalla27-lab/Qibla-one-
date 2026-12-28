const AR = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
// Un verset par jour, choisi dans cette liste puis lu dans le texte embarqué
const DAILY = [[2, 152], [2, 153], [2, 186], [2, 201], [2, 286], [3, 8], [3, 139], [3, 159], [6, 162], [7, 23], [7, 156], [9, 51], [11, 88], [12, 87], [13, 28], [14, 7], [16, 90], [16, 97], [17, 23], [18, 10], [20, 114], [21, 87], [24, 35], [25, 63], [25, 74], [29, 69], [31, 17], [33, 41], [35, 34], [39, 53], [40, 60], [41, 34], [42, 43], [46, 15], [47, 7], [49, 13], [50, 16], [55, 60], [57, 4], [59, 22], [64, 11], [65, 3], [67, 2], [73, 20], [87, 14], [93, 5], [94, 6], [99, 7]];
let snap, cv, shortcuts = [];
const svg = $('#sky svg'), NS = 'http://www.w3.org/2000/svg', el = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
function draw() {
  if (!cv) return; const box = $('#sky').getBoundingClientRect(), W = box.width, H = box.height, hz = H * .68, peak = Math.max(...cv.pts.map(p => p[1]));
  // Hauteur réelle le jour, adoucie sous l'horizon pour que Fajr et Isha restent lisibles
  const amp = (hz - 74) * (.62 + .38 * Math.min(1, peak / 65)), X = t => (t - cv.from) / (cv.to - cv.from) * W, Y = a => a >= 0 ? hz - a / peak * amp : hz + (H - hz - 8) * Math.tanh(-a / 14);
  const now = Date.now(), P = cv.pts.map(([t, a]) => [t, X(t), Y(a), a]), d = p => p.map((x, i) => (i ? 'L' : 'M') + x[1].toFixed(1) + ' ' + x[2].toFixed(1)).join('');
  document.body.style.setProperty('--hz', $('#sky').offsetTop + hz + 'px');
  const i = P.findIndex(p => p[0] > now); let cur = null, past = i < 0 ? P : P.slice(0, i);
  if (i > 0) { const a = P[i - 1], b = P[i], k = (now - a[0]) / (b[0] - a[0]); cur = [now, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k]; past = [...past, cur]; }
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.replaceChildren(el('path', { class: 'path', d: d(P) }), ...(past.length > 1 ? [el('path', { class: 'done', d: d(past) })] : []), el('line', { class: 'hz', x1: 0, x2: W, y1: hz, y2: hz }), ...cv.marks.map(m => el('circle', { class: 'dot' + (m.at <= now ? ' past' : ''), cx: X(m.at), cy: Y(m.alt), r: m.key === 'sunrise' ? 3.5 : 6 })), ...(cur ? [el('circle', { class: 'halo', cx: cur[1], cy: cur[2], r: 24 }), el('circle', { class: 'sun', cx: cur[1], cy: cur[2], r: 12 })] : []));
  $('#marks').replaceChildren(...cv.marks.map(m => { const low = m.alt < -4, e = h('div.m.' + m.key + (low ? '.low' : '') + (m.at <= now ? '.past' : '') + (m.at === snap.next.at ? '.nx' : ''), {}, m.key === 'sunrise' ? 'Lever' : snap.names[m.key], h('b', {}, m.time)); e.style.left = Math.max(34, Math.min(W - 34, X(m.at) + (m.key === 'sunrise' ? -16 : m.key === 'maghrib' ? 20 : 0))) + 'px'; e.style.top = Y(m.alt) + 'px'; return e; }));
}
function clock() { if (!snap) return; $('#count').textContent = 'dans ' + left(snap.next.at - Date.now(), true); }
async function load() {
  [snap, cv] = await Promise.all([call('prayer'), call('curve')]); const s = await call('settings');
  $('#next').replaceChildren(snap.names[snap.next.key] + (cv.tomorrow ? ' demain à ' : ' à ') + snap.next.time, h('span.ar', { lang: 'ar' }, AR[snap.next.key]));
  $('#hijri').textContent = snap.hijri.text; $('#greg').replaceChildren(snap.date + ', ', h('button', { onclick: () => call('open', 'qibla://reglages/') }, snap.city.name + (s.cityGuessed ? ' (à confirmer)' : '')));
  shortcuts = s.shortcuts; favs(); clock(); draw(); verse();
}
function favs() {
  $('#fav').replaceChildren(...shortcuts.map((s, i) => { const host = new URL(s.url).hostname.replace(/^www\./, ''), t = h('span.t', { 'aria-hidden': 'true' }, s.title[0].toUpperCase()); return h('div.f', {}, h('a', { href: s.url, title: s.url }, t, h('span', {}, s.title)), h('button.x', { 'aria-label': 'Retirer ' + s.title, onclick: () => { shortcuts.splice(i, 1); save(); } }, icon('close'))); }),
    shortcuts.length < 11 && h('div.f', {}, h('button.new', { onclick: () => { $('#dlg form').reset(); $('#dlg .err').hidden = true; $('#dlg').showModal(); } }, h('span.t', {}, icon('plus')), h('span', {}, 'Ajouter'))));
}
const save = () => { call('set', { shortcuts }); favs(); };
$('#no').onclick = () => $('#dlg').close();
$('#yes').onclick = () => { const f = $('#dlg form'), t = f.t.value.trim(); let u = f.u.value.trim(); try { u = new URL(/^https?:\/\//.test(u) ? u : 'https://' + u); if (!/\./.test(u.hostname) && u.hostname !== 'localhost') throw 0; } catch { $('#dlg .err').hidden = false; return; } shortcuts.push({ title: t || u.hostname.replace(/^www\./, ''), url: u.href }); save(); $('#dlg').close(); };
$('#dlg form').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#yes').click(); } };
async function verse() {
  const Q = await (await fetch('/data/quran.json')).json(), n = Math.floor(Date.parse(snap.dayKey) / 864e5) % DAILY.length, [s, v] = DAILY[n], x = Q[s - 1], [ar, fr] = x.v[v - 1];
  $('#verse').replaceChildren(h('p.q', { lang: 'ar' }, quranText(ar)), h('p', {}, fr), h('a', { href: `qibla://coran/?s=${s}&v=${v}` }, `${x.tr} ${s}:${v}`));
}
$('#s').onsubmit = e => { e.preventDefault(); call('submit', $('#s input').value); };
if (qibla.platform !== 'android' && document.documentElement.classList.contains('web')) $('#fav').addEventListener('contextmenu', e => { e.preventDefault(); $('#fav').classList.toggle('edit'); });
if (qibla.platform === 'android') {
  // Appui long sur un raccourci : affiche les croix de suppression
  $('#fav').addEventListener('contextmenu', e => { e.preventDefault(); $('#fav').classList.toggle('edit'); });
  const asked = r => { $('#ask').hidden = r.notif && r.exact; draw(); };
  call('reminders').then(asked); $('#asky').onclick = async () => asked(await call('askReminders'));
}
if (qibla.platform === 'web') call('installTip').then(t => { if (!t) return; $('#ask p').textContent = t; $('#asky').textContent = 'Compris'; $('#ask').hidden = false; draw(); $('#asky').onclick = () => { call('installSeen'); $('#ask').hidden = true; draw(); }; });
on('prayer', load); on('settings', load); new ResizeObserver(draw).observe($('#sky')); setInterval(clock, 1000); setInterval(draw, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); }); load();
