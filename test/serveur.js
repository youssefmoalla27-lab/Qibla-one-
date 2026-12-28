// Petit serveur de fichiers pour les essais de la version Web, dans un sous-dossier comme sur GitHub Pages.
const http = require('http'), fs = require('fs'), path = require('path'), site = path.join(__dirname, '../site');
const T = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
module.exports = (port, { html = t => t, post = () => {}, plus = {} } = {}) => new Promise(ok => { const s = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'); if (q.method === 'POST') { let b = ''; q.on('data', d => b += d); q.on('end', () => { post(u.pathname, b); r.end('ok'); }); return; }
  let f = u.pathname.replace(/^\/qibla\//, ''); if (f === u.pathname || f.includes('..')) { r.writeHead(404); return r.end(); } if (!f) f = 'index.html';
  if (plus[f]) { r.writeHead(200, { 'content-type': T[f.split('.').pop()] }); return r.end(plus[f]); }
  let d; try { d = fs.readFileSync(path.join(site, f)); } catch { r.writeHead(404); return r.end(); }
  if (f.endsWith('.html')) d = html(d.toString(), f); r.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'text/plain' }); r.end(d);
}); s.listen(port, '127.0.0.1', () => ok(s)); });
