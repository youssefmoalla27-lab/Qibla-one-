// Génère src/data/* à partir de sources/, des listes StevenBlack et de GeoNames.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'src/data');
const src = f => JSON.parse(fs.readFileSync(path.join(root, 'sources', f)));
fs.mkdirSync(out, { recursive: true });
const write = (f, d) => { fs.writeFileSync(path.join(out, f), typeof d === 'string' ? d : JSON.stringify(d)); console.log(f, (fs.statSync(path.join(out, f)).size / 1e6).toFixed(2) + ' Mo'); };

// Coran
const ar = src('quran-ar.json').quran, fr = src('quran-fr.json').quran;
const surahs = src('surahs.json').map(s => ({ ...s, v: [] }));
ar.forEach((v, i) => {
  const f = fr[i];
  if (f.chapter !== v.chapter || f.verse !== v.verse) throw new Error('Décalage arabe/français ' + v.chapter + ':' + v.verse);
  // Les appels de note [123] renvoient à des notes absentes du fichier : on ne garde que le texte.
  surahs[v.chapter - 1].v.push([v.text.trim(), f.text.replace(/\s*\[\d+\]/g, '').trim()]);
});
surahs.forEach(s => { if (s.v.length !== s.n) throw new Error('Sourate incomplète ' + s.id); });
write('quran.json', surahs);
write('surahs.json', surahs.map(({ id, ar, tr, fr, n }) => ({ id, ar, tr, fr, n })));

// Récitateurs : riwaya de Hafs seulement (même numérotation que le texte) et minutage disponible
const names = new Map(src('reciters-fr.json').reciters.flatMap(r => r.moshaf.map(m => [m.server, [r.name, m.name]])));
const kind = n => /Mojawwad/i.test(n) ? 'mujawwad' : /Educateur/i.test(n) ? 'enseignement' : 'murattal';
write('reciters.json', src('timing-reads.json')
  .filter(r => r.soar_count === 114 && r.rewaya.trim() === 'حفص عن عاصم' && names.has(r.folder_url))
  .map(r => { const [n, m] = names.get(r.folder_url); return { id: r.id, name: n.replace(/\s+/g, ' ').trim(), kind: kind(m), url: r.folder_url }; })
  .sort((a, b) => a.name.localeCompare(b.name, 'fr')));

// Villes : [nom, pays, lat, lng, fuseau, population]
const tz = require('tz-lookup');
const cities = require('all-the-cities').filter(c => c.population >= 1000 && c.featureCode !== 'PPLX').map(c => {
  const [lng, lat] = c.loc.coordinates;
  return [c.name, c.country, +lat.toFixed(4), +lng.toFixed(4), tz(lat, lng), c.population];
}).sort((a, b) => b[5] - a[5]);
write('cities.json', cities);

// Filtres
const parse = f => fs.readFileSync(path.join(root, 'sources', f), 'utf8').split('\n')
  .filter(l => l.startsWith('0.0.0.0 ')).map(l => l.split(/\s+/)[1].toLowerCase()).filter(h => h.includes('.') && h !== '0.0.0.0');
const adult = new Set(parse('hosts-adult.txt')), gambling = new Set([...parse('hosts-gambling.txt'),
  // Opérateurs francophones absents de la liste amont
  ...'fdj.fr pmu.fr winamax.fr winamax.com betclic.fr betclic.com unibet.fr unibet.com zebet.fr zeturf.fr pokerstars.fr pokerstars.com bwin.fr bwin.com netbet.fr vbet.fr genybet.fr parionssport.fr francepari.fr feelingbet.fr partypoker.fr 1xbet.com stake.com betway.com ladbrokes.be circus.be napoleongames.be'.split(' ')]);
write('block-adult.txt', [...adult].join('\n'));
write('block-gambling.txt', [...gambling].filter(h => !adult.has(h)).join('\n'));
write('block-ads.txt', [...new Set(parse('hosts-ads.txt'))].filter(h => !adult.has(h) && !gambling.has(h)).join('\n'));
write('block-sizes.json', Object.fromEntries(['adult', 'gambling', 'ads'].map(k => [k, fs.readFileSync(path.join(out, `block-${k}.txt`), 'utf8').split('\n').length])));
