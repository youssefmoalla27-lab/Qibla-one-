// Test de bout en bout, exécuté dans le vrai navigateur contre un petit serveur local :
//   electron test/e2e.js   (puis PHASE=2 avec le même QIBLA_PROFILE pour vérifier la reprise de session)
const electron = require('electron'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const shots = process.env.SHOTS;
process.env.QIBLA_TEST = '1'; process.env.QIBLA_PROFILE ||= fs.mkdtempSync(path.join(os.tmpdir(), 'qibla-e2e-'));
const errs = [];
electron.app.on('web-contents-created', (_e, wc) => wc.on('console-message', e => { if (e.level === 'error') errs.push(wc.getURL().slice(0, 60) + ' ' + e.message); }));
require('../src/main.js');
electron.app.setPath('downloads', process.env.QIBLA_PROFILE);
setTimeout(() => { console.error('ÉCHEC délai global'); process.exit(1); }, 75000);
const srv = http.createServer((q, r) => {
  if (q.url === '/fichier.bin') { r.setHeader('Content-Disposition', 'attachment; filename="essai.bin"'); return r.end(Buffer.alloc(5000)); }
  r.setHeader('Content-Type', 'text/html; charset=utf-8');
  r.end(`<title>Page ${q.url}</title><h1>Bonjour mot mot</h1><a id="n" target="_blank" href="/deux">deux</a> <a id="i" href="qibla://reglages/">interne</a> <a id="d" href="/fichier.bin">fichier</a><p id="ua"></p><script>window.pont=typeof qibla;ua.textContent=navigator.userAgent</script>`);
}).listen(0);
const wait = async (f, m, t = 8000) => { const e = Date.now() + t; for (;;) { const v = await f(); if (v) return v; if (Date.now() > e) throw new Error('Délai dépassé : ' + m); await new Promise(r => setTimeout(r, 80)); } };
(async () => {
  const base = `http://localhost:${srv.address().port}`;
  const app = { evaluate: async (f, x) => f(electron, x) };
  const T = f => app.evaluate(f), st = () => T(() => appTest.state());
  const js = (code, which = 'tab') => app.evaluate(async (_, [c, w]) => { const wc = w === 'ui' ? appTest.win().webContents : w === 'panel' ? appTest.panel().webContents : w === 'popup' ? appTest.popup().webContents : appTest.tabs().find(t => t.id === appTest.state().tabs.find(x => x.active).id).view.webContents; return wc.executeJavaScript(c, true); }, [code, which]);
  const step = async (n, f) => { await f(); console.log('ok  ' + n); };
  const type = async v => { await js(`url.focus();url.value=${JSON.stringify(v)};url.dispatchEvent(new Event('input'))`, 'ui'); }, enter = () => js(`document.querySelector('#omni').requestSubmit()`, 'ui');
  const url = async m => wait(async () => { const s = await st(); return !s.nav.loading && s.nav.url.match(m) && s; }, 'url ' + m);
  const snap = async (name, w, hh) => { if (!shots) return; if (w) await app.evaluate((_, [a, b]) => appTest.win().setContentSize(a, b), [w, hh]); await new Promise(r => setTimeout(r, 700)); require('child_process').execSync(`import -window root ${shots}/${name}.png 2>/dev/null || xwd -root -silent | convert xwd:- ${shots}/${name}.png`); };
  await wait(() => T(() => appTest.win() && appTest.win().webContents.getURL()), 'fenêtre');
  if (process.env.PHASE === '2') { await step('session et réglages repris après redémarrage', async () => { const s = await wait(async () => (await st()).tabs.length === 2 && st(), 'reprise'); assert.equal(await T(() => appTest.S().city.name), 'Saint-Étienne'); assert(s.tabs.some(t => /\/un$/.test(t.url) || /\/deux$/.test(t.url))); }); return electron.app.exit(0); }
  await url('accueil');
  await step('accueil : prochaine prière et verset', async () => { await wait(() => js(`!!document.querySelector('#verse .q')&&/dans/.test(count.textContent)&&document.querySelectorAll('.m').length===6`), 'accueil'); });
  await step('ville : recherche et changement', async () => { const c = await T(() => appTest.API.cities('saint etienne')); assert.equal(c[0].name, 'Saint-Étienne'); await app.evaluate((_, c) => appTest.API.setCity(c), c[0]); assert.equal(await T(() => appTest.S().method), 'fr12'); });
  await snap('accueil');
  await step('navigation, pas de pont sur le Web, agent neutre', async () => { await type(base + '/un'); await enter(); await url('/un'); assert.equal(await js('pont'), 'undefined'); assert(!/Electron|Qibla One/i.test(await js('ua.textContent'))); });
  await step('lien vers page interne refusé', async () => { await js('i.click()'); await new Promise(r => setTimeout(r, 400)); assert.match((await st()).nav.url, /\/un$/); });
  await step('cadre interne inaccessible depuis le Web', async () => { assert.equal(await js(`new Promise(r=>{const f=document.createElement('iframe');f.src='qibla://reglages/';f.onload=()=>{let t='bloqué';try{t=f.contentDocument.body.innerText}catch{}r(t)};document.body.append(f);setTimeout(()=>r('bloqué'),1500)})`), 'bloqué'); });
  await step('target=_blank ouvre un onglet', async () => { await js('n.click()'); const s = await url('/deux'); assert.equal(s.tabs.length, 2); });
  await step('recherche dans la page', async () => { await T(() => appTest.UI_API.find('mot')); await wait(() => js(`cnt.textContent==='1 sur 2'`, 'ui'), 'compteur'); });
  await step('téléchargement', async () => { await js('d.click()'); await wait(async () => (await T(() => appTest.API.library().downloads))[0]?.state === 'completed', 'fini'); });
  await step('favori, historique, suggestions', async () => { await T(() => appTest.UI_API.bookmark()); assert((await st()).nav.marked); const l = await T(() => appTest.API.library()); assert.equal(l.history.length, 2); assert.equal(l.bookmarks.length, 1); await type('yassine'); await wait(() => js(`document.querySelectorAll('.i').length>=2&&/Ya-Sin/.test(document.body.innerText)`, 'popup'), 'suggestions'); await snap('suggestions'); await js('url.blur()', 'ui'); });
  await step('site adulte et pari bloqués', async () => { await type('http://www.winamax.fr/'); await enter(); await url('bloque'); await wait(() => js(`/jeux d’argent/.test(document.body.innerText)`), 'texte'); await snap('bloque'); await type('https://fr.pornhub.com'); await enter(); await wait(() => js(`/pour adultes/.test(document.body.innerText)`), 'adulte'); });
  await step('erreur réseau', async () => { await type('http://localhost:1/'); await enter(); await url('erreur'); });
  await step('verset par la barre d’adresse', async () => { await type('18:10'); await enter(); await url('coran'); await wait(() => js(`document.querySelector('.v.on')?.dataset.v==='10'&&document.querySelectorAll('.v').length===110`), 'verset 10'); await snap('coran'); });
  await step('Coran : recherche de texte, mode continu', async () => { await js(`q.value='orphelin';q.dispatchEvent(new Event('input'))`); assert(await js(`document.querySelectorAll('.hit').length>5`)); await js(`q.value='';q.dispatchEvent(new Event('input'));document.querySelector('#tr').click()`); assert(await js(`document.querySelectorAll('.flow .a').length===110`)); await snap('coran-continu'); await js(`document.querySelector('#tr').click()`); });
  for (const p of ['priere', 'qibla', 'tasbih', 'invocations', 'coran']) await step('panneau ' + p, async () => { await app.evaluate((_, x) => appTest.UI_API.panel(x), p); await wait(() => js(`document.body&&document.body.innerText.length>40&&location.host==='${p}'`, 'panel').catch(() => 0), p); await snap('panneau-' + p); });
  await step('tasbih compte et enregistre', async () => { await T(() => appTest.UI_API.panel('tasbih')); await wait(() => js(`location.host==='tasbih'&&!!document.querySelector('.b')`, 'panel').catch(() => 0), 'tasbih'); await js(`for(let i=0;i<35;i++)tap.click()`, 'panel'); assert.equal(await js('n.textContent', 'panel'), '2'); await T(() => appTest.UI_API.panel(null)); });
  for (const p of ['reglages', 'priere', 'qibla', 'invocations', 'bibliotheque']) await step('page ' + p, async () => { await app.evaluate((_, x) => appTest.API.open(`qibla://${x}/`), p); await url(p); await wait(() => js(`document.body.innerText.length>40`), p); await snap('page-' + p); });
  await step('heure de prière : bandeau et pause des vidéos', async () => { await T(() => appTest.prayerTime('asr')); assert.equal((await st()).banner.name, 'Asr'); await wait(() => js(`!document.querySelector('#banner').hidden`, 'ui'), 'bandeau affiché'); await snap('bandeau'); await js(`bdone.click()`, 'ui'); await wait(async () => !(await st()).banner, 'fermé'); assert.equal((await T(() => appTest.API.prayer())).done.asr, 1); });
  await step('verrou du filtrage', async () => { const r = await T(async () => { const A = appTest.API, t = async f => { try { return await f(); } catch (e) { return e.message; } }; await A.setPin('4321'); const a = await t(() => A.setFilter({ adult: false })), b = await t(() => A.unlock('0000')), c = await t(() => A.allowOnce('https://a.fr')); await A.unlock('4321'); A.setFilter({ gambling: true }); await A.setPin(null); return [a, b, c, JSON.stringify(A.settings()).includes('hash')]; }); assert.deepEqual(r, ['VERROU', 'Code incorrect.', 'VERROU', false]); });
  await step('onglet privé sans historique', async () => { const n = (await T(() => appTest.API.library().history.length)); await T(() => appTest.UI_API.newTab(true)); await type(base + '/secret'); await enter(); await url('/secret'); assert.equal(await T(() => appTest.API.library().history.length), n); const s = await st(); await app.evaluate((_, id) => appTest.UI_API.close(id), s.tabs.find(t => t.active).id); });
  for (const [n, t] of [['clair', 'clair'], ['sombre', 'sombre']]) { await app.evaluate((_, x) => { appTest.API.set({ theme: x }); appTest.API.open('qibla://accueil/'); }, t); await url('accueil'); await wait(() => js(`!!document.querySelector('#verse .q')`), 'verset');
    // Le ciel est redessiné quand le verset le fait rétrécir : aucune heure ne couvre les raccourcis ni le verset
    await wait(() => js(`(() => { const s = document.querySelector('#sky').getBoundingClientRect(), v = document.querySelector('#sky svg').viewBox.baseVal; return Math.abs(v.height - s.height) < 1 && [...document.querySelectorAll('.m')].every(m => m.getBoundingClientRect().bottom <= Math.min(document.querySelector('#fav').getBoundingClientRect().top, document.querySelector('#verse').getBoundingClientRect().top)); })()`), 'ciel ' + n); await snap('theme-' + n); }
  await snap('etroit', 700, 760);
  await new Promise(r => setTimeout(r, 600));
  console.log(errs.length ? 'ERREURS CONSOLE\n' + [...new Set(errs)].join('\n') : 'aucune erreur de console'); electron.app.quit();
})().catch(e => { console.error('ÉCHEC', e); process.exit(1); });
