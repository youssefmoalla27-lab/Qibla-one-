const K = { search: 'search', url: 'globe', quran: 'coran', page: 'home', bookmark: 'star', history: 'clock' };
const mark = i => $$('.i').forEach((e, n) => e.classList.toggle('on', n === i));
on('items', ({ items, sel }) => { $('#l').replaceChildren(...items.map(x => h('div.i', { role: 'option', onmousedown: e => { e.preventDefault(); qibla.call('pick', x.url); } }, icon(K[x.kind]), h('div', {}, h('b', {}, x.title), h('small', {}, x.sub)), x.ar && h('span.ar', { lang: 'ar' }, x.ar)))); mark(sel); });
on('select', mark);
