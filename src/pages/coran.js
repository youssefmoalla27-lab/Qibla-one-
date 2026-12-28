let Q, R, set, s = 1, v = 1, follow = true, times = null, timesKey = '', repeat = false, loadedKey = '';
const au = $('#au'), txt = $('#text'), P = new URLSearchParams(location.search), pad = n => String(n).padStart(3, '0');
const save = o => { Object.assign(set, o); call('set', { quran: o }).catch(() => {}); };
const rec = () => R.find(r => r.id === set.reciter) || R[0];
const isMark = (a, b) => set.marks.some(m => m[0] === a && m[1] === b);
const end = n => h('span.end', {}, '\u00a0\u06dd' + arNum(n));

function list(f = '') {
  const n = x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' '), k = n(f.trim()), L = $('#list'), m = /^(\d{1,3})\s*:\s*(\d{1,3})$/.exec(k);
  if (m && Q[m[1] - 1]?.v[m[2] - 1]) return L.replaceChildren(row(Q[m[1] - 1], +m[2]));
  const sq = k.replace(/[^a-z0-9]/g, ''), hits = Q.filter(x => !k || String(x.id) === k || n(x.tr).replace(/[^a-z]/g, '').includes(sq || '§') || n(x.fr).includes(k) || (/[\u0621-\u064a]/.test(f) && x.ar.includes(f.trim())));
  const out = [];
  if (!k && set.marks.length) out.push(h('div.lab', {}, 'Versets marqués'), ...set.marks.map(([a, b]) => row(Q[a - 1], b)), h('div.lab', {}, 'Sourates'));
  out.push(...hits.map(x => row(x)));
  if (k.length > 2 && !/^\d+$/.test(k)) {
    const found = []; let c = 0; const ar = /[\u0621-\u064a]/.test(f), bare = t => t.replace(/[\u064b-\u065f\u0670\u06d6-\u06ed\u08f0-\u08f3\u0640]/g, '').replace(/[ٱأإآ]/g, 'ا').replace(/ی/g, 'ي'), kk = ar ? bare(f.trim()) : k;
    for (const x of Q) x.v.forEach((y, i) => { if ((ar ? bare(y[0]) : n(y[1])).includes(kk)) { c++; if (found.length < 60) found.push(h('button.s.hit', { onclick: () => go(x.id, i + 1) }, h('b', {}, `${x.tr} ${x.id}:${i + 1}`), h('small', {}, y[1].length > 130 ? y[1].slice(0, 130) + '…' : y[1]))); } });
    if (c) out.push(h('div.lab', {}, `${c} verset${c > 1 ? 's' : ''}${c > 60 ? ', les 60 premiers' : ''}`), ...found);
  }
  L.scrollTop = 0; L.replaceChildren(...(out.length ? out : [h('div.lab', {}, 'Aucun résultat. Essayez un autre mot.')]));
  if (!k) $('[aria-current=true]', L)?.scrollIntoView({ block: 'center' });
}
const row = (x, y) => h('button.s', { 'aria-current': String(!y && x.id === s), onclick: () => go(x.id, y || 1) }, h('span', {}, x.id), h('span', {}, x.tr + (y ? `, verset ${y}` : ''), h('small', {}, x.fr)), h('span.ar', { lang: 'ar' }, x.ar));

function render() {
  const x = Q[s - 1]; document.title = `${x.tr}, Coran`; txt.style.setProperty('--sz', set.size + 'px'); $('#tr').setAttribute('aria-pressed', set.fr);
  const head = [h('div.head', {}, h('div.ar', { lang: 'ar' }, 'سورة ' + x.ar), h('h1', {}, x.tr), h('p', {}, `${x.fr}, ${x.n} versets, ${x.type === 'meccan' ? 'mecquoise' : 'médinoise'}`))];
  if (s !== 1 && s !== 9) head.push(h('p.q.bas', { lang: 'ar' }, quranText(Q[0].v[0][0])));
  const body = set.fr ? x.v.map(([a, f], i) => h('div.v', { 'data-v': i + 1 }, h('p.q', { lang: 'ar' }, quranText(a), end(i + 1)), h('p.fr', {}, h('sup', {}, i + 1), f), h('div.act', {},
      h('button.ib', { title: 'Écouter à partir d’ici', 'aria-label': `Écouter à partir du verset ${i + 1}`, onclick: () => playFrom(i + 1) }, icon('play')), h('button.ib', { title: 'Marquer', 'aria-label': `Marquer le verset ${i + 1}`, 'aria-pressed': String(isMark(s, i + 1)), onclick: e => mark(i + 1, e.currentTarget) }, icon('star', isMark(s, i + 1))),
      h('button.ib', { title: 'Copier', 'aria-label': `Copier le verset ${i + 1}`, onclick: async () => { const c = `${a}\n\n${f}\n(${x.tr} ${s}:${i + 1}, trad. Rachid Maach)`; qibla.platform === 'android' ? await call('copy', c) : await navigator.clipboard.writeText(c); toast('Verset copié'); } }, icon('copy')))))
    : [h('p.q.flow', { lang: 'ar' }, x.v.map(([a], i) => [h('span.a', { 'data-v': i + 1, onclick: () => playFrom(i + 1) }, quranText(a), end(i + 1)), ' ']))];
  txt.replaceChildren(...head, ...body, h('div.nx', {}, s > 1 ? h('button.btn', { onclick: () => go(s - 1, 1) }, icon('back'), Q[s - 2].tr) : h('span'), s < 114 && h('button.btn', { onclick: () => go(s + 1, 1) }, Q[s].tr, icon('fwd'))));
  focusV(v, true);
}
function focusV(n, jump) { v = n; $$('.on', txt).forEach(e => e.classList.remove('on')); const e = $(`[data-v="${n}"]`, txt); if (e && (n > 1 || !au.paused)) { e.classList.add('on'); if (jump || follow) e.scrollIntoView({ block: 'center', behavior: jump ? 'auto' : 'smooth' }); } else if (jump) txt.scrollTop = 0; $('#what').textContent = `${Q[s - 1].tr}, verset ${n} sur ${Q[s - 1].n}`; }
function go(a, b, keep) { const was = !au.paused; if (a !== s && !keep) { au.pause(); loadedKey = ''; } s = a; v = b; save({ s, v }); $('#side').classList.remove('on'); render(); list($('#q').value); if (was && !keep) playFrom(b); }
function mark(n, b) { const i = set.marks.findIndex(m => m[0] === s && m[1] === n); i >= 0 ? set.marks.splice(i, 1) : set.marks.push([s, n]); save({ marks: set.marks }); b.replaceChildren(icon('star', i < 0)); b.setAttribute('aria-pressed', i < 0); if (!$('#q').value) list(); }

/* Récitation synchronisée */
async function ready() {
  const key = rec().id + '/' + s; if (loadedKey === key) return;
  au.src = rec().url + pad(s) + '.mp3'; loadedKey = key; times = null;
  try { const r = await fetch(`https://www.mp3quran.net/api/v3/ayat_timing?surah=${s}&read=${rec().id}`); const t = await r.json(); if (Array.isArray(t) && t.length && loadedKey === key) times = t.map(x => [x.ayah, x.start_time / 1000, x.end_time / 1000]); } catch { times = null; }
}
const at = n => times?.find(t => t[0] === n);
async function playFrom(n) {
  follow = true; focusV(n);
  try { await ready(); const t = n > 1 || repeat ? at(n) : null; if (n > 1 && !t) toast('Minutage indisponible, lecture depuis le début'); au.currentTime = t ? t[1] : 0; await au.play(); }
  catch (e) { if (e.name !== 'AbortError') { loadedKey = ''; toast('Lecture impossible. Vérifiez la connexion.'); } }
}
function sync() {
  if (au.paused || !times) return; const c = au.currentTime, t = times.find(x => c >= x[1] && c < x[2]);
  if (repeat) { const k = at(v); if (k && (c >= k[2] - .06 || c < k[1] - .5)) { au.currentTime = k[1]; return; } return; }
  if (t && t[0] > 0 && t[0] !== v) { focusV(t[0]); save({ v }); }
}
setInterval(sync, 120);
au.ontimeupdate = () => { if (au.duration && !seeking) $('#seek').value = 1000 * au.currentTime / au.duration; };
au.onplay = au.onpause = () => { $('#pp').replaceChildren(icon(au.paused ? 'play' : 'pause', true)); $('#pp').setAttribute('aria-label', au.paused ? 'Écouter' : 'Pause'); if (['android', 'web'].includes(qibla.platform)) call('playing', !au.paused, `${Q[s - 1].tr}, ${rec().name}`); };
on('media', () => au.pause());
au.onended = () => { if (repeat) return playFrom(v); if (s < 114) { loadedKey = ''; go(s + 1, 1, true); playFrom(1); } };
au.onerror = () => { if (au.src && loadedKey) { loadedKey = ''; toast('Lecture impossible. Vérifiez la connexion.'); } };
let seeking = false; $('#seek').oninput = () => seeking = true; $('#seek').onchange = e => { seeking = false; if (au.duration) au.currentTime = e.target.value / 1000 * au.duration; };
$('#pp').onclick = () => !au.paused ? au.pause() : au.currentTime && loadedKey === rec().id + '/' + s ? au.play().catch(() => playFrom(v)) : playFrom(v);
$('#pv').onclick = () => { const n = Math.max(1, v - 1); au.paused ? (focusV(n, true), au.currentTime && (loadedKey = '')) : playFrom(n); }; $('#nv').onclick = () => { const n = Math.min(Q[s - 1].n, v + 1); au.paused ? (focusV(n, true), au.currentTime && (loadedKey = '')) : playFrom(n); };
$('#rep').onclick = e => { repeat = !repeat; e.currentTarget.setAttribute('aria-pressed', repeat); toast(repeat ? `Le verset ${v} sera répété` : 'Répétition arrêtée'); };
$('#rec').onchange = e => { const was = !au.paused; au.pause(); loadedKey = ''; save({ reciter: +e.target.value }); if (was) playFrom(v); };
for (const e of ['wheel', 'touchmove']) txt.addEventListener(e, () => { follow = false; }, { passive: true });
document.addEventListener('keydown', e => { if (e.key === ' ' && !/INPUT|SELECT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); $('#pp').click(); } });
$('#q').oninput = e => list(e.target.value); $('#open').onclick = () => { $('#side').classList.add('on'); $('#q').focus(); }; $('#hide').onclick = () => $('#side').classList.remove('on');
$('#minus').onclick = () => { save({ size: Math.max(22, set.size - 3) }); txt.style.setProperty('--sz', set.size + 'px'); }; $('#more').onclick = () => { save({ size: Math.min(64, set.size + 3) }); txt.style.setProperty('--sz', set.size + 'px'); };
$('#tr').onclick = () => { save({ fr: !set.fr }); render(); }; $('#tab').onclick = () => call('open', `qibla://coran/?s=${s}&v=${v}`, { tab: true });
(async () => {
  [Q, R, set] = [await (await fetch('/data/quran.json')).json(), await (await fetch('/data/reciters.json')).json(), (await call('settings')).quran];
  s = Math.min(114, Math.max(1, +P.get('s') || (P.has('s') ? 1 : set.s))); v = Math.min(Q[s - 1].n, Math.max(1, +P.get('v') || (P.has('s') ? 1 : set.v)));
  const dup = new Set(R.filter((r, i) => R.some((o, j) => i !== j && o.name === r.name)).map(r => r.id));
  $('#rec').replaceChildren(...R.map(r => h('option', { value: String(r.id), selected: r.id === set.reciter }, r.name + (r.kind !== 'murattal' || dup.has(r.id) ? ` (${r.kind})` : '')))); $('#pp').append(icon('play', true));
  list(); render(); if (P.has('s')) save({ s, v });
})();
