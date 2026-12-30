// Service worker: pages always come from the network (no stale cache); only a small "no internet" page is kept for offline use.
const OFF = 'el-offline-v1';
self.addEventListener('install', e => e.waitUntil(caches.open(OFF).then(c => c.add(new Request('offline.html', { cache: 'reload' }))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).catch(() => caches.match('offline.html'))); return; }
  e.respondWith(fetch(e.request));
});
