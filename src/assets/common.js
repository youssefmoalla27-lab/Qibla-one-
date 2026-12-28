// Outils partagés par les pages internes
const ICONS = {
  back: 'M15 5l-7 7 7 7', fwd: 'M9 5l7 7-7 7', reload: 'M20 12a8 8 0 1 1-2.4-5.7L20 8.5M20 4v4.5h-4.5', stop: 'M6 6l12 12M18 6L6 18', home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  star: 'M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8z', menu: 'M5 7h14M5 12h14M5 17h14', plus: 'M12 5v14M5 12h14', close: 'M7 7l10 10M17 7L7 17', search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3L20 20',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z', warn: 'M12 4l9 16H3zM12 10v4M12 17v.2', coran: 'M12 7c-2-1.6-4.6-2-8-2v13c3.400 0 6 .4 8 2 2-1.6 4.600-2 8-2V5c-3.400 0-6 .4-8 2zM12 7v13', priere: 'M3 17h18M7 17a5 5 0 0 1 10 0M12 5v3M5 9l1.700 1.700M19 9l-1.700 1.700M7 20.500h10',
  qibla: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.500 8.500l-2 5-5 2 2-5z', tasbih: 'M12 4.200a.1.1 0 1 0 0-.1M16.800 5.800a.1.1 0 1 0 0-.1M19.300 10a.1.1 0 1 0 0-.1M18.300 14.600a.1.1 0 1 0 0-.1M14.600 17.300a.1.1 0 1 0 0-.1M9.400 17.300a.1.1 0 1 0 0-.1M5.700 14.600a.1.1 0 1 0 0-.1M4.700 10a.1.1 0 1 0 0-.1M7.200 5.800a.1.1 0 1 0 0-.1M12 18.500V22',
  invocations: 'M7.500 20.500C5 17.500 4 14.500 4 10.500c0-1.400 1.700-1.600 2.100-.3L8 14V5.500c0-1.400 2.300-1.400 2.300 0v15M16.500 20.500c2.500-3 3.500-6 3.500-10 0-1.400-1.700-1.600-2.100-.3L16 14V5.500c0-1.400-2.300-1.400-2.300 0v15', reglages: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', prev: 'M18 6l-8 6 8 6zM6 6v12', next: 'M6 6l8 6-8 6zM18 6v12', repeat: 'M5 11V9a3 3 0 0 1 3-3h11l-3-3M19 13v2a3 3 0 0 1-3 3H5l3 3', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', check: 'M5 12.500l4.500 4.500L19 7.500', dl: 'M12 4v11M7 11l5 5 5-5M5 20h14', sound: 'M5 9.500v5h3l5 4v-13l-5 4zM16.500 9a4 4 0 0 1 0 6', mute: 'M5 9.500v5h3l5 4v-13l-5 4zM17 10l4 4M21 10l-4 4', list: 'M9 6h11M9 12h11M9 18h11M4.500 6v.1M4.500 12v.1M4.500 18v.1', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', tab: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3.500 6 3.500 9s-.5 6-3.500 9c-3-3-3.500-6-3.500-9S9 6 12 3z', shield: 'M12 3l7 3v5c0 5-3 8.500-7 10-4-1.500-7-5-7-10V6z', minus: 'M5 12h14',
};
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
function icon(name, fill) { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ico'); s.setAttribute('aria-hidden', 'true'); if (name === 'tasbih') s.style.strokeWidth = 3; if (fill) s.style.fill = 'currentColor'; p.setAttribute('d', ICONS[name]); s.append(p); return s; }
// h('div.classe', {attributs}, ...enfants) ; le texte passe toujours par des nœuds texte
function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.'), e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && !['list', 'type'].includes(k) && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat(9).filter(k => k != null && k !== false)); return e;
}
$$('[data-i]').forEach(e => e.prepend(icon(e.dataset.i)));
async function call(m, ...a) { const r = await qibla.call(m, ...a); if (r.err) throw new Error(r.err); return r.ok; }
const handlers = {};
const on = (n, f) => (handlers[n] ||= []).push(f);
qibla.on((n, d) => (handlers[n] || []).forEach(f => f(d)));
on('look', l => { document.documentElement.dataset.phase = l.phase; document.documentElement.dataset.mode = l.mode; });
const isPanel = new URLSearchParams(location.search).has('panneau');
if (isPanel) document.documentElement.classList.add('panneau');
function left(ms, sec) { const s = Math.max(0, Math.round(ms / 1000)), H = Math.floor(s / 3600), M = Math.floor(s / 60) % 60; if (sec && s < 60) return `${s} s`; const m = Math.ceil(s / 60), hh = Math.floor(m / 60); return hh ? `${hh} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; }
const arNum = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
// Évite une coupure de ligne à l'intérieur d'un mot devant l'alif suscrit
const quranText = t => t.replace(/ \u0670/g, '\u00a0\u0670');
let toastT; function toast(m) { let t = $('.toast'); if (!t) document.body.append(t = h('div.toast', { role: 'status' })); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
