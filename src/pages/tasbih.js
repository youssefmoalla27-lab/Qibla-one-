const D = [['سُبْحَانَ اللَّهِ', 'Subhanallah, gloire à Allah', 33], ['الْحَمْدُ لِلَّهِ', 'Al-hamdulillah, louange à Allah', 33], ['اللَّهُ أَكْبَرُ', 'Allahou akbar, Allah est le plus grand', 34]];
let t;
const pos = () => { if (t.mode === 'libre') return [null, t.count, 33]; let c = t.count; for (let i = 0; i < 3; i++) { if (c < D[i][2] || i === 2) return [i, c, D[i][2]]; c -= D[i][2]; } };
function draw() {
  const [i, c, max] = pos(), NS = 'http://www.w3.org/2000/svg', lit = t.mode === 'libre' ? (c && c % max === 0 ? max : c % max) : c;
  $('#ph').textContent = i === null ? '' : D[i][0]; $('#tr').textContent = i === null ? 'Compteur libre' : D[i][1]; $('#n').textContent = c; $('#of').textContent = i === null ? '' : `sur ${max}`;
  $('svg').replaceChildren(...Array.from({ length: max }, (_, k) => { const a = (k / max) * 2 * Math.PI, e = document.createElementNS(NS, 'circle'); e.setAttribute('cx', 134 * Math.sin(a)); e.setAttribute('cy', -134 * Math.cos(a)); e.setAttribute('r', 9.5); e.setAttribute('class', 'b' + (k < lit ? ' on' : '')); return e; }));
  $$('.seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === t.mode)); $('#tot').textContent = t.total ? `${t.total.toLocaleString('fr-FR')} au total` : ''; $('#un').disabled = !t.count;
  $('#end').textContent = t.mode === 'priere' && t.count >= 100 ? 'Série de 100 terminée. Un nouvel appui recommence.' : '';
}
const save = () => { draw(); call('set', { tasbih: t }); };
const add = () => { navigator.vibrate?.(t.count % 33 === 32 ? 60 : 12); if (t.mode === 'priere' && t.count >= 100) t.count = 0; t.count++; t.total++; save(); };
$('#tap').onclick = add; $('#un').onclick = () => { if (t.count) { t.count--; t.total--; save(); } }; $('#rz').onclick = () => { t.count = 0; save(); }; $$('.seg button').forEach(b => b.onclick = () => { t.mode = b.dataset.m; t.count = 0; save(); });
document.addEventListener('keydown', e => { if (e.key === ' ' && e.target.tagName !== 'BUTTON' && !e.repeat) { e.preventDefault(); add(); } });
call('settings').then(s => { t = s.tasbih; draw(); });
