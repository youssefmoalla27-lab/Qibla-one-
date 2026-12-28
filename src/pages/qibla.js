const tel = ['android', 'web'].includes(qibla.platform);
const NS = 'http://www.w3.org/2000/svg', el = (t, a, x) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (x) e.textContent = x; return e; };
const pt = (deg, r) => [r * Math.sin(deg * Math.PI / 180), -r * Math.cos(deg * Math.PI / 180)];
const DIR = ['nord', 'nord-nord-est', 'nord-est', 'est-nord-est', 'est', 'est-sud-est', 'sud-est', 'sud-sud-est', 'sud', 'sud-sud-ouest', 'sud-ouest', 'ouest-sud-ouest', 'ouest', 'ouest-nord-ouest', 'nord-ouest', 'nord-nord-ouest'];
let bearing = null;
async function load() {
  const q = await call('qibla'), b = bearing = q.bearing, d = Math.round(Math.abs(q.delta));
  $('#t').textContent = `${Math.round(b)}° depuis le nord, vers l’${DIR[Math.round(b / 22.5) % 16]}`.replace(/l’(nord|sud)/, 'le $1'); $('#k').textContent = `Depuis ${q.city.name}. La Kaaba est à ${q.km.toLocaleString('fr-FR')} km.`;
  const g = []; for (let a = 0; a < 360; a += 15) { const [x1, y1] = pt(a, 128), [x2, y2] = pt(a, a % 90 ? 122 : 116); g.push(el('line', { class: 'tick', x1, y1, x2, y2 })); }
  const [nx, ny] = pt(b, 92), line = (deg, r, c) => { const [x2, y2] = pt(deg, r); return el('line', { class: c, x1: 0, y1: 0, x2, y2 }); };
  const kaaba = el('g', { transform: `translate(${nx} ${ny}) rotate(${b})` }); kaaba.append(el('rect', { class: 'kb', x: -13, y: -13, width: 26, height: 26, rx: 3 }), el('line', { x1: -13, x2: 13, y1: -5, y2: -5, stroke: 'var(--card)', 'stroke-width': 3 }));
  const sun = []; if (q.up) { const [x, y] = pt(q.sun.az, 104), [ax, ay] = pt(q.sun.az, 46), [bx, by] = pt(b, 46); sun.push(line(q.sun.az, 90, 'sl'), el('path', { class: 'arc', d: `M${ax} ${ay}A46 46 0 0 ${q.delta > 0 ? 1 : 0} ${bx} ${by}` }), el('circle', { class: 'sn', cx: x, cy: y, r: 10 })); }
  $('#c').replaceChildren(el('circle', { class: 'ring', r: 130 }), ...g, ...sun, line(b, 78, 'ne'), kaaba, ...[['N', 0], ['E', 90], ['S', 180], ['O', 270]].map(([t, a]) => { const [x, y] = pt(a, 146); return el('text', { x, y, class: a ? '' : 'n' }, t); }));
  const T = [];
  if (q.up) T.push(h('p', {}, h('b', {}, `S’orienter avec le soleil, à ${q.time}. `), d < 4 ? 'Faites face au soleil : la qibla est droit devant vous.' : d > 176 ? 'Tournez le dos au soleil : la qibla est droit devant vous.' : `Faites face au soleil, sans le regarder directement, puis tournez de ${d}° vers la ${q.delta > 0 ? 'droite' : 'gauche'}.`));
  else T.push(h('p', {}, 'Le soleil est couché. Utilisez une boussole et visez ', h('b', {}, `${Math.round(b)}°`), '.'));
  if (q.facing) T.push(h('p', {}, `Aujourd’hui à ${q.facing.time}, le soleil est exactement dans la direction de la qibla.`)); if (q.shadow) T.push(h('p', {}, `Aujourd’hui à ${q.shadow.time}, votre ombre pointe vers la qibla.`));
  T.push(h('p.muted.small', {}, tel ? 'La boussole d’un téléphone peut se tromper près du métal ou d’un aimant. En cas de doute, vérifiez avec le soleil.' : 'Un ordinateur n’a pas de boussole. L’angle est calculé à partir du centre de votre ville, depuis le nord géographique. Une boussole indique le nord magnétique, qui peut s’en écarter de quelques degrés.'));
  $('#how').replaceChildren(...T);
}
// Téléphone : le cadran suit la boussole, « devant vous » est en haut de l'écran
let dial = 0;
const consigne = () => { $('#turn').textContent = 'Tenez le téléphone à plat, loin des objets métalliques.'; };
if (tel) {
  consigne();
  call('compass', true).then(r => { if (r === 'appui') $('#turn').replaceChildren(h('button.btn.main', { onclick: async () => { consigne(); try { await call('compassAsk'); } catch (e) { $('#turn').textContent = e.message; } } }, 'Activer la boussole')); });
  if (qibla.platform === 'android') document.addEventListener('visibilitychange', () => call('compass', !document.hidden));
  on('cap', ({ deg, ok }) => {
    if (deg == null) { $('#turn').textContent = 'Cet appareil n’a pas de boussole.'; return; }
    dial += ((-deg - dial + 540) % 360 + 360) % 360 - 180; $('#c').style.transform = `rotate(${dial}deg)`; if (bearing == null) return;
    const d = Math.round(((bearing - deg + 540) % 360 + 360) % 360 - 180), a = Math.abs(d); $('#c').classList.toggle('ok', a <= 4);
    $('#turn').textContent = !ok ? 'Boussole imprécise : dessinez un 8 avec le téléphone.' : a <= 4 ? 'La qibla est devant vous' : `Tournez de ${a}° vers la ${d > 0 ? 'droite' : 'gauche'}`;
  });
}
on('prayer', load); on('settings', load); setInterval(load, 60000); load();
