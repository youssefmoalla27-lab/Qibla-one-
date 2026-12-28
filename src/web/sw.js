// Hors connexion : tout ce qui sert à la prière et à la lecture est gardé sur l'appareil.
const V = '__VERSION__', FICHIERS = __FICHIERS__;
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k !== V && k !== 'calendrier').map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (u.origin !== location.origin || e.request.method !== 'GET') return;
  e.respondWith((async () => {
    if (u.pathname.endsWith('/prieres.ics')) return await caches.match(e.request, { ignoreSearch: true }) || Response.error();
    const c = await caches.open(V), r = await c.match(e.request, { ignoreSearch: true }); if (r) return r;
    const n = await fetch(e.request); if (n.ok) c.put(e.request, n.clone()); return n;
  })());
});
