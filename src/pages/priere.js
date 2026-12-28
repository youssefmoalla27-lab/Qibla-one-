const AR = { fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' }, F = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
let p, ym;
const ck = (k, on, day, cls) => h('button.' + cls, { 'aria-pressed': String(!!on), 'aria-label': `${p.names[k]}${day ? ' du ' + day : ''}, prière accomplie`, title: on ? 'Accomplie' : 'Marquer comme accomplie', onclick: e => call('done', k, e.currentTarget.getAttribute('aria-pressed') !== 'true', day) }, cls === 'ck' ? icon('check') : null);
const clock = () => { if (p) $('#next').textContent = `${p.names[p.next.key]} dans ${left(p.next.at - Date.now(), true)}`; };
async function load(d) {
  p = d || await call('prayer'); clock(); $('#place').textContent = p.city.name; $('#dates').textContent = `${p.date}, ${p.hijri.text}`;
  $('#times').replaceChildren(...Object.keys(AR).map(k => h('li.' + k + (p.next.at === p.today[k] ? '.nx' : ''), {}, k === 'sunrise' ? h('i.gap') : ck(k, p.done[k], null, 'ck'), h('span', {}, p.names[k]), k !== 'sunrise' && h('span.ar', { lang: 'ar' }, AR[k]), h('b', {}, p.times[k]))));
  $('#night').textContent = `Milieu de la nuit à ${p.times.midnight}, dernier tiers à partir de ${p.times.lastThird}.`;
  const w = await call('week'); $('#week').replaceChildren(h('span'), ...w.map(x => h('span.d', {}, x.label.replace('.', ''), h('br'), x.day)), ...F.flatMap(k => [h('span.l', {}, p.names[k]), ...w.map(x => ck(k, x.done[k], x.key, 'c'))]));
  $('#ev').replaceChildren(...(await call('events')).map(e => h('li', {}, h('b', {}, e.name), h('span', {}, e.date), h('span.muted', {}, e.inDays ? `dans ${e.inDays} jour${e.inDays > 1 ? 's' : ''}` : 'aujourd’hui'))));
  if (!ym) ym = [p.today.y, p.today.m]; month();
}
async function month() {
  const [y, m] = ym, r = await call('month', y, m); $('#mt').textContent = new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) + ', ' + p.city.name;
  $('thead').replaceChildren(h('tr', {}, ['Jour', 'Hégire', 'Fajr', 'Lever', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map(x => h('th', { scope: 'col' }, x))));
  $('tbody').replaceChildren(...r.map(d => h('tr' + (d.friday ? '.fr' : '') + (p.today.y === y && p.today.m === m && p.today.d === d.d ? '.now' : ''), {}, h('td', {}, `${d.dow} ${d.d}`), h('td.dim', {}, d.hijri), d.t.map((t, i) => h('td' + (i === 1 ? '.dim' : ''), {}, t)))));
}
const mv = d => { const x = new Date(ym[0], ym[1] - 1 + d, 1); ym = [x.getFullYear(), x.getMonth() + 1]; month(); };
$('#mp').onclick = () => mv(-1); $('#mn').onclick = () => mv(1); $('#pr').onclick = () => qibla.platform === 'android' ? call('print') : print(); $('#bm').onclick = () => call('open', 'qibla://priere/', { tab: true }); $('#br').onclick = () => call('open', 'qibla://reglages/', { tab: true });
on('prayer', load); setInterval(clock, 1000); load();
