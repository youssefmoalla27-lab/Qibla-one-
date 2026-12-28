// Essai dans le vrai Safari du simulateur d'iPhone (sur Mac, avec Xcode). Chaque page se vérifie elle-même puis envoie son résultat.
const { execFileSync } = require('child_process'), fs = require('fs'), shots = process.env.SHOTS || 'captures'; fs.mkdirSync(shots, { recursive: true });
const sim = (...a) => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8', timeout: 300000 }), sleep = ms => new Promise(r => setTimeout(r, ms));
const PAGES = {
  'index.html': `document.querySelector('.m b') && document.querySelector('#verse .q')?.textContent.length > 5`,
  'coran.html?s=36': `document.querySelectorAll('.v').length > 80`,
  'priere.html': `document.body.innerText.includes('Maghrib')`,
  'qibla.html': `/depuis le nord/.test(document.body.innerText) && document.querySelector('#turn').textContent.length > 5`,
  'tasbih.html': `document.querySelector('#n') && (document.querySelector('#n').textContent !== '0' || (document.querySelector('#tap').click(), false))`,
  'invocations.html': `document.querySelectorAll('.d .q').length > 10`,
  'reglages.html': `document.querySelector('#rap .btn') && document.querySelector('#city').value`,
};
const ESSAI = `const fautes = []; addEventListener('error', e => fautes.push(e.message)); addEventListener('unhandledrejection', e => fautes.push(String(e.reason))); document.addEventListener('securitypolicyviolation', e => fautes.push('CSP ' + e.violatedDirective + ' ' + e.blockedURI));
const C = {${Object.entries(PAGES).map(([p, c]) => `${JSON.stringify(p.split('?')[0])}: () => ${c}`).join(',')}}, page = location.pathname.split('/').pop() || 'index.html', t0 = Date.now();
const i = setInterval(async () => { let ok = false; try { ok = !!C[page](); } catch (e) { fautes.push(e.message); } if (!ok && Date.now() - t0 < 40000) return; clearInterval(i); await document.fonts.ready;
  const nav = document.querySelector('.onglets').getBoundingClientRect(); fetch('resultat', { method: 'POST', body: JSON.stringify({ page, ok, fautes, largeur: document.documentElement.scrollWidth, ecran: innerWidth, nav: Math.round(nav.bottom) - innerHeight, police: document.fonts.check('16px Readex'), boussole: typeof DeviceOrientationEvent?.requestPermission, sw: !!navigator.serviceWorker, ua: navigator.userAgent }) }); }, 250);`;
(async () => {
  const recu = {}, attente = {}; await require('./serveur')(8123, { plus: { 'essai.js': ESSAI }, html: t => t.replace('</body>', '<script src="essai.js"></script></body>'), post: (_u, b) => { const r = JSON.parse(b); recu[r.page] = r; attente[r.page]?.(); } });
  const l = JSON.parse(sim('list', 'devices', 'available', '-j')).devices, ios = Object.keys(l).filter(k => /iOS/.test(k) && l[k].some(d => /iPhone/.test(d.name))).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop(), d = l[ios].find(x => /^iPhone \d+$/.test(x.name)) || l[ios].find(x => /iPhone/.test(x.name));
  console.log(`${d.name}, ${ios.split('.').pop()}`); if (d.state !== 'Booted') sim('boot', d.udid); sim('bootstatus', d.udid, '-b'); await sleep(8000);
  let mal = 0;
  for (const p of Object.keys(PAGES)) {
    const n = p.split('?')[0], fini = new Promise(r => { attente[n] = r; }); let r;
    for (let k = 0; k < 3 && !recu[n]; k++) { try { sim('openurl', d.udid, 'http://localhost:8123/qibla/' + p); } catch (e) { console.log('  nouvel essai :', e.message.split('\n')[0]); } await Promise.race([fini, sleep(60000)]); }
    r = recu[n]; await sleep(2500); sim('io', d.udid, 'screenshot', `${shots}/iphone-${n.replace('.html', '')}.png`);
    const bon = r && r.ok && !r.fautes.length && r.largeur <= r.ecran && Math.abs(r.nav) <= 1 && r.police && r.boussole === 'function'; if (!bon) mal++; console.log(bon ? 'ok ' : 'ÉCHEC', n, bon ? '' : JSON.stringify(r || 'aucune réponse'));
    if (!bon) console.log(`::error::iPhone ${n} ${JSON.stringify(r || 'aucune réponse')}`);
  }
  console.log(Object.values(recu)[0]?.ua); process.exit(mal ? 1 : 0);
})().catch(e => { console.log('::error::' + e.message); process.exit(1); });
