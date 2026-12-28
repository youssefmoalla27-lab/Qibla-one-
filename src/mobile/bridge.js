// Pont des pages internes sur téléphone. « qiblaNatif » est injecté par Android,
// uniquement pour nos propres adresses ; les sites Web n'y ont pas accès.
(() => {
  const wait = new Map(), subs = []; let seq = 0;
  qiblaNatif.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const r = wait.get(m.id); wait.delete(m.id); r?.(m); } else subs.forEach(f => f(m.ev, m.data)); };
  window.qibla = { platform: 'android', call: (m, ...a) => new Promise(r => { const id = ++seq; wait.set(id, r); qiblaNatif.postMessage(JSON.stringify({ id, m, a })); }), on: f => subs.push(f) };
  qiblaNatif.postMessage('{"m":"bonjour"}');
  document.documentElement.classList.add('mobile');
  // Dans une page interne, un lien qibla:// passe par le navigateur
  document.addEventListener('click', e => { const a = e.target.closest?.('a[href^="qibla:"]'); if (a) { e.preventDefault(); qibla.call('open', a.getAttribute('href')); } });
})();
