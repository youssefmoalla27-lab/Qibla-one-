// Règles pures de filtrage, communes au PC et au téléphone.

// Teste le domaine puis chacun de ses parents : a.b.exemple.com → b.exemple.com → exemple.com
function inSet(set, host) {
  for (let h = host; h.includes('.'); h = h.slice(h.indexOf('.') + 1)) if (set.has(h)) return true;
  return false;
}
const ADULT_TLD = /\.(xxx|porn|sex|adult|sexy|cam)$/;
const ADULT_WORD = /porn|xvideo|xnxx|xhamster|hentai/;

const cleanHost = v => {
  try { return new URL(/^[a-z]+:\/\//i.test(v) ? v : 'http://' + v.trim()).hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, ''); } catch { return ''; }
};

const GOOGLE = /^(www\.)?google\.[a-z.]{2,6}$/;
// Force le mode strict des moteurs : renvoie l'URL corrigée, ou null si rien à changer
function safeSearch(raw) {
  const u = new URL(raw), h = u.hostname, set = (k, v) => { if (u.searchParams.get(k) === v) return null; u.searchParams.set(k, v); return u.href; };
  if (GOOGLE.test(h) && /^\/(search|images)/.test(u.pathname)) return set('safe', 'active');
  if (/(^|\.)bing\.com$/.test(h) && /^\/(search|images|videos)/.test(u.pathname)) return set('adlt', 'strict');
  if (/^(www\.)?duckduckgo\.com$/.test(h) && u.searchParams.has('q')) return set('kp', '1');
  if (/^(www\.)?qwant\.com$/.test(h) && u.searchParams.has('q')) return set('s', '2');
  if (/(^|\.)search\.yahoo\.com$/.test(h) && u.searchParams.has('p')) return set('vm', 'r');
  return null;
}
const isYouTube = h => /(^|\.)(youtube\.com|youtube-nocookie\.com|youtubei\.googleapis\.com)$/.test(h);

module.exports = { inSet, ADULT_TLD, ADULT_WORD, cleanHost, safeSearch, isYouTube };
