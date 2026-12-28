// Fabrique toutes les icônes à partir de build/logo.png, et le carillon Android (mêmes notes que sur PC).
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const out = (f, d) => { const p = path.join(ROOT, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, d); }, W = (f, d) => out('android/app/src/main/res/' + f, d);
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'build/logo.png')).toString('base64'), L = 1254;
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  // Dessine la zone [x, y, taille] du logo dans un carré ; « r » arrondit les coins, « o » dessine par-dessus un fond flou
  const shot = async (size, [x, y, w], { r = 0, inset = 0 } = {}) => {
    await p.setViewportSize({ width: size, height: size });
    const im = (k, pos, st = '') => `<img src="${logo}" style="position:absolute;width:${L * k}px;left:${pos - x * k}px;top:${pos - y * k}px;${st}">`, k = (size - 2 * inset) / w;
    const box = (i, a, st = '') => `<div style="position:absolute;inset:${i}px;overflow:hidden;${st}">${a}</div>`;
    await p.setContent(`<style>*{margin:0}body{background:transparent}</style>${box(0, (inset ? `<div style="position:absolute;inset:0;background:linear-gradient(#0a2a78,#12408f 45%,#0b1c40 70%,#0a1a3a)"></div>` : '') + box(inset, im(k, 0), inset ? `-webkit-mask:linear-gradient(90deg,transparent,#000 3%,#000 97%,transparent),linear-gradient(transparent,#000 3%,#000 97%,transparent);-webkit-mask-composite:source-in;mask-composite:intersect` : ''), `border-radius:${r}%`)}`);
    await p.waitForFunction(() => [...document.images].every(i => i.complete)); return p.screenshot({ omitBackground: true });
  };
  const PLEIN = [27, 27, 1200], ENTIER = [8, 0, 1238], EMBLEME = [310, 92, 640]; // sans le liseré, logo complet, compas seul (lisible en petit)
  const app = await shot(512, ENTIER, { r: 22 }); out('src/assets/icon.png', await shot(256, ENTIER, { r: 22 })); out('build/icon.png', app);
  const ic = []; for (const s of [256, 48, 32, 16]) ic.push([s, await shot(s, s > 48 ? ENTIER : EMBLEME, { r: 22 })]);
  const head = Buffer.alloc(6 + 16 * ic.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(ic.length, 4); let off = head.length;
  ic.forEach(([s, d], i) => { const o = 6 + 16 * i; head[o] = head[o + 1] = s % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(d.length, o + 8); head.writeUInt32LE(off, o + 12); off += d.length; });
  out('build/icon.ico', Buffer.concat([head, ...ic.map(x => x[1])]));
  // iPhone et application Web : iOS et Android arrondissent eux-mêmes
  out('src/web/icones/apple-180.png', await shot(180, PLEIN)); out('src/web/icones/192.png', await shot(192, ENTIER, { r: 22 })); out('src/web/icones/512.png', app); out('src/web/icones/masque-512.png', await shot(512, PLEIN, { inset: 51 })); out('src/web/icones/favicon-32.png', await shot(32, EMBLEME, { r: 22 }));
  // Android : la zone toujours visible fait 72 sur 108
  W('mipmap-xxxhdpi/ic_fond.png', await shot(432, PLEIN, { inset: 72 })); 
  await b.close();
  W('mipmap-anydpi-v26/ic_launcher.xml', '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@mipmap/ic_fond" /><foreground android:drawable="@android:color/transparent" /><monochrome android:drawable="@drawable/ic_mono" /></adaptive-icon>\n');
  const V = (n, t, body) => W(`drawable/${n}.xml`, `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="${t}dp" android:height="${t}dp" android:viewportWidth="${t}" android:viewportHeight="${t}">${body}</vector>\n`);
  // Compas : cercle ouvert en haut sur la Kaaba, aiguille au centre
  const compas = '<path android:pathData="M15.6 5.2a8.3 8.3 0 1 1 -7.2 0" android:strokeColor="#FFF" android:strokeWidth="1.7" android:strokeLineCap="round" /><path android:pathData="M9.7 2h4.6v4.6h-4.6z" android:fillColor="#FFF" /><path android:pathData="M16.2 8.700l-2.700 6.800l-1.500 -2.900l-3.900 -.200z" android:fillColor="#FFF" />';
  V('ic_qibla', 24, compas); V('ic_mono', 108, `<group android:translateX="30" android:translateY="30" android:scaleX="2" android:scaleY="2">${compas}</group>`);
  const sr = 32000, n = sr * 6.2 | 0, d = new Float64Array(n);
  [392, 523.25, 587.33, 392].forEach((f, i) => [1, 2.01, 3.02].forEach((k, j) => { const t0 = .05 + i * .9, g = [.22, .06, .025][j] * 2.4, D = 2.8 / (j + 1); for (let x = 0; x < 3 * sr; x++) { const t = x / sr, at = (t0 * sr | 0) + x; if (at >= n) break; const e = t < .02 ? t / .02 : t < D ? Math.pow(.0001 / g, (t - .02) / (D - .02)) : 0; d[at] += g * e * Math.sin(2 * Math.PI * f * k * t); } }));
  const peak = d.reduce((m, x) => Math.max(m, Math.abs(x)), 0), w = Buffer.alloc(44 + n * 2); w.write('RIFF', 0); w.writeUInt32LE(36 + n * 2, 4); w.write('WAVEfmt ', 8); w.writeUInt32LE(16, 16); w.writeUInt16LE(1, 20); w.writeUInt16LE(1, 22); w.writeUInt32LE(sr, 24); w.writeUInt32LE(sr * 2, 28); w.writeUInt16LE(2, 32); w.writeUInt16LE(16, 34); w.write('data', 36); w.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) w.writeInt16LE(Math.round(d[i] / peak * .9 * 32767), 44 + i * 2); W('raw/carillon.wav', w); 
  console.log('Icônes et carillon prêts');
})();
