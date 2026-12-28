if (qibla.platform === 'darwin') document.documentElement.classList.add('mac');
const url = $('#url'), fi = $('#find input'); let st = null, snap = null, items = [], sel = 0, typed = '', dragId = null;
const run = (m, ...a) => call(m, ...a).catch(() => {});
const shown = u => { if (!u || u.startsWith('qibla://accueil')) return ''; const m = /^qibla:\/\/(bloque|erreur)\/\?/.exec(u); if (m) return new URL(u).searchParams.get('u') || ''; if (u.startsWith('qibla:')) return u.replace(/\/(\?.*)?$/, ''); try { return decodeURI(u); } catch { return u; } };
const QIBLA_ICON = u => ({ coran: 'coran', priere: 'priere', qibla: 'qibla', tasbih: 'tasbih', invocations: 'invocations', reglages: 'reglages', bibliotheque: 'star', bloque: 'shield', erreur: 'warn' })[/^qibla:\/\/(\w+)/.exec(u)?.[1]] || 'home';
function favicon(t) { if (t.url.startsWith('qibla:')) return icon(QIBLA_ICON(t.url)); if (!t.favicon) return icon('globe'); return h('img', { src: t.favicon, alt: '', onerror: e => e.target.replaceWith(icon('globe')) }); }
function render() {
  $('#tabs').replaceChildren(...st.tabs.map((t, i) => h('div.tab' + (t.active ? '.on' : '') + (t.priv ? '.priv' : '') + (t.loading ? '.load' : ''), {
    role: 'tab', 'aria-selected': String(t.active), tabindex: '0', title: t.title, draggable: true,
    onmousedown: e => { if (e.button === 0 && !e.target.closest('button')) run('tab', t.id); }, onauxclick: e => { if (e.button === 1) run('close', t.id); }, onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') run('tab', t.id); if (e.key === 'Delete') run('close', t.id); },
    oncontextmenu: e => { e.preventDefault(); run('tabMenu', t.id); }, ondragstart: () => { dragId = t.id; }, ondragover: e => e.preventDefault(), ondrop: () => { if (dragId && dragId !== t.id) run('move', dragId, i); },
  }, favicon(t), h('span', {}, t.title || t.url), (t.audible || t.muted) && h('button', { 'aria-label': t.muted ? 'Rétablir le son' : 'Couper le son', onclick: () => run('mute', t.id) }, icon(t.muted ? 'mute' : 'sound')), h('button.x', { 'aria-label': 'Fermer l’onglet', onclick: () => run('close', t.id) }, icon('close')))));
  const n = st.nav; $('#back').disabled = !n.back; $('#fwd').disabled = !n.fwd;
  $('#reload').replaceChildren(icon(n.loading ? 'stop' : 'reload')); $('#reload').title = n.loading ? 'Arrêter' : 'Actualiser (Ctrl+R)';
  if (document.activeElement !== url || !typed) { const v = shown(n.url); if (url.value !== v) { url.value = v; if (document.activeElement === url) url.select(); } }
  const web = /^https?:/.test(n.url), s = $('#sec'); s.className = n.priv ? 'priv' : n.url.startsWith('http:') ? 'warn' : ''; s.replaceChildren(n.priv ? 'Privé' : icon(!web ? 'search' : n.url.startsWith('https:') ? 'lock' : 'warn')); s.title = n.priv ? 'Rien n’est conservé après la fermeture' : n.url.startsWith('http:') ? 'Connexion non chiffrée' : web ? 'Connexion chiffrée' : '';
  $('#mark').hidden = !web; $('#mark').replaceChildren(icon('star', n.marked)); $('#mark').setAttribute('aria-pressed', n.marked);
  $('#zoom').hidden = n.zoom === 100; $('#zoom').textContent = n.zoom + ' %';
  $$('#rail [data-p]').forEach(b => b.setAttribute('aria-pressed', st.panel === b.dataset.p));
  $('#find').hidden = !st.find; $('#banner').hidden = !st.banner;
  if (st.banner) { $('#banner b').textContent = `C’est l’heure de ${st.banner.name}`; $('#banner span').textContent = st.banner.time; }
  const d = $('#dl'); d.hidden = !st.dl; st.dl?.n ? d.dataset.pct = st.dl.pct + ' %' : delete d.dataset.pct;
  $('#rail').style.top = 92 + (st.banner ? 46 : 0) + (st.find ? 46 : 0) + 'px';
}
on('state', s => { st = s; render(); }); on('prayer', p => { snap = p; clock(); });
function clock() { if (!snap) return; const l = snap.next.at - Date.now(); $('#next b').textContent = snap.names[snap.next.key]; $('#next span').textContent = l > 0 ? `${snap.next.time}, dans ${left(l, true)}` : snap.next.time; $('#next').classList.toggle('soon', l < 10 * 60000); }
setInterval(clock, 1000);

for (const [id, m] of [['back'], ['fwd'], ['reload'], ['home'], ['mark', 'bookmark']]) $('#' + id).onclick = () => run(m || id);
$('#add').onclick = () => run('newTab'); $('#next').onclick = () => run('panel', 'priere'); $('#set').onclick = () => run('open', 'qibla://reglages/', { tab: true }); $('#dl').onclick = () => run('open', 'qibla://bibliotheque/?o=telechargements', { tab: true });
$('#menu').onclick = e => { const r = e.currentTarget.getBoundingClientRect(); run('menu', r.left - 200, r.bottom + 4); };
$$('#rail [data-p]').forEach(b => b.onclick = () => run('panel', b.dataset.p)); $('#strip').ondblclick = e => { if (e.target.id === 'tabs') run('newTab'); };
$('#bdone').onclick = () => { run('done', st.banner.key, true); play({ kind: 'aucun' }); }; $('#bx').onclick = () => run('banner');

// Barre d'adresse
const hide = () => { items = []; run('hideSuggest'); };
let q = 0;
async function suggest() { const v = url.value, n = ++q; if (!v.trim()) return hide(); const r = $('#omni').getBoundingClientRect(); const x = await call('suggest', v, { x: r.left, y: r.bottom + 4, width: r.width }); if (n === q) { items = x; sel = 0; } }
url.onfocus = () => setTimeout(() => { if (document.activeElement === url) url.select(); }); url.oninput = () => { typed = url.value; suggest(); };
url.onblur = () => { typed = ''; setTimeout(() => { hide(); if (st && document.activeElement !== url) url.value = shown(st.nav.url); }, 160); };
url.onkeydown = e => {
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; run('select', sel); url.value = sel ? (items[sel].kind === 'quran' || items[sel].kind === 'page' ? items[sel].title : items[sel].url) : typed; }
  if (e.key === 'Escape') { typed = ''; hide(); url.value = shown(st.nav.url); run('focusPage'); }
};
$('#omni').onsubmit = e => { e.preventDefault(); const v = url.value, it = sel && items[sel]; typed = ''; q++; url.blur(); hide(); it ? run('open', it.url) : run('submit', v); };
on('focus-bar', () => { url.focus(); url.select(); });

// Recherche dans la page
fi.oninput = () => { run('find', fi.value); if (!fi.value) $('#cnt').textContent = ''; }; fi.onkeydown = e => { if (e.key === 'Enter') run('find', fi.value, e.shiftKey); if (e.key === 'Escape') run('closeFind'); };
$('#fp').onclick = () => run('find', fi.value, true); $('#fn').onclick = () => run('find', fi.value); $('#fx').onclick = () => run('closeFind');
on('focus-find', () => { fi.focus(); fi.select(); if (fi.value) run('find', fi.value); }); on('found', r => { $('#cnt').textContent = r.n ? `${r.i} sur ${r.n}` : 'Aucun résultat'; });

// Son de l'heure de prière : carillon synthétisé, ou fichier choisi par l'utilisateur
let ctx; const au = $('#adhan');
function play({ kind, volume = .8 }) {
  au.pause(); if (ctx) { ctx.close(); ctx = null; }
  if (kind === 'fichier') { au.src = '/adhan-perso?' + Date.now(); au.volume = volume; au.play().catch(() => play({ kind: 'carillon', volume })); }
  if (kind === 'carillon') {
    ctx = new AudioContext(); const t0 = ctx.currentTime + .05;
    [392, 523.25, 587.33, 392].forEach((f, i) => [1, 2.01, 3.02].forEach((k, j) => { const o = ctx.createOscillator(), g = ctx.createGain(), t = t0 + i * .9; o.frequency.value = f * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(volume * [.22, .06, .025][j], t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + 2.8 / (j + 1)); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 3); }));
  }
}
on('sound', play);
Promise.all([call('state'), call('prayer')]).then(([s, p]) => { st = s; snap = p; render(); clock(); if (!shown(s.nav.url)) url.focus(); });
