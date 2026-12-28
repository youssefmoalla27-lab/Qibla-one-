// Filtrage par domaine côté PC : charge les listes en mémoire.
const fs = require('fs'), path = require('path');
const { inSet, ADULT_TLD, ADULT_WORD, cleanHost, safeSearch, isYouTube } = require('./filter-rules');
const DATA = path.join(__dirname, 'data');
const load = f => new Set(fs.readFileSync(path.join(DATA, f), 'utf8').split('\n'));
const lists = { adult: load('block-adult.txt'), gambling: load('block-gambling.txt'), ads: load('block-ads.txt') };

// Renvoie la catégorie bloquante, ou null
function check(host, f) {
  host = host.toLowerCase().replace(/\.$/, '');
  if (f.allow?.length && inSet(new Set(f.allow), host)) return null;
  if (f.block?.length && inSet(new Set(f.block), host)) return 'custom';
  if (f.adult && (inSet(lists.adult, host) || ADULT_TLD.test(host) || ADULT_WORD.test(host))) return 'adult';
  if (f.gambling && inSet(lists.gambling, host)) return 'gambling';
  if (f.ads && inSet(lists.ads, host)) return 'ads';
  return null;
}

module.exports = { check, safeSearch, isYouTube, cleanHost, sizes: Object.fromEntries(Object.entries(lists).map(([k, s]) => [k, s.size])) };
