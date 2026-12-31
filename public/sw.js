// Shows reminders, and keeps the app and opened books available offline.
const CACHE = 'bible-365-v1';
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.add('/')).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const save = (res) => { if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request.mode === 'navigate' ? '/' : e.request, copy))); } return res; };
  if (e.request.mode === 'navigate' && u.pathname !== '/') return;
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).then(save).catch(() => caches.match('/')));
  else if (/^\/(assets|bible|icons)\//.test(u.pathname)) e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then(save)));
});
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(m.title || 'Bible 365', { body: m.body || 'Today’s reading is ready.', icon: '/icons/icon-192.png', badge: '/icons/badge.png', tag: 'reading', renotify: true }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((ws) => (ws[0] ? ws[0].focus() : self.clients.openWindow('/'))));
});
