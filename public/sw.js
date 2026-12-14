/* Findly service worker: עובד מהרשת, ושומר עותק של דף הבית למצב בלי חיבור */
const C = 'findly-v2';
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(['/', '/tr.js', '/manifest.webmanifest', '/icons/icon-192.png', '/favicon.svg']))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin || r.url.includes('/api/')) return;
  e.respondWith(fetch(r).then(res => { if (res.ok && (r.mode === 'navigate' || /\.(js|png|webmanifest)$/.test(r.url))) { const cp = res.clone(); caches.open(C).then(c => c.put(r.mode === 'navigate' ? '/' : r, cp)); } return res; }).catch(() => caches.match(r.mode === 'navigate' ? '/' : r)));
});
