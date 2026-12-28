// Assemble l'interface du téléphone et la copie dans l'application Android.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), src = path.join(root, 'src'), out = path.join(root, 'android/app/src/main/assets');
require('esbuild').buildSync({ entryPoints: [path.join(src, 'mobile/app.js')], bundle: true, minify: true, format: 'iife', target: 'chrome100', charset: 'utf8', outfile: path.join(src, 'mobile/app.bundle.js') });
fs.rmSync(out, { recursive: true, force: true });
for (const d of ['pages', 'assets', 'data', 'mobile']) fs.cpSync(path.join(src, d), path.join(out, d), { recursive: true, filter: f => !/(chrome|suggestions)\.(html|css|js)$|mobile\/app\.js$|surahs\.json$|block-sizes\.json$/.test(f) });
console.log('Interface mobile prête');
