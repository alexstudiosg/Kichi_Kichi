const CACHE = 'ibb-kichi-pwa-v1.2.0';
const ASSETS = [
  './', './index.html', './styles.css?v=1.2.0', './app.js?v=1.2.0', './event-data.js?v=1.2.0', './manifest.webmanifest',
  './collab-logo.png', './icon-32.png', './icon-64.png', './icon-180.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const request = event.request;
  const isShell = request.mode === 'navigate' || /\.(?:html|css|js)$/.test(new URL(request.url).pathname);
  if (isShell) {
    event.respondWith(fetch(request).then(response => {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(request, copy));
      return response;
    }).catch(() => caches.match(request).then(cached => cached || caches.match('./index.html'))));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    const copy = response.clone();
    caches.open(CACHE).then(cache => cache.put(request, copy));
    return response;
  })));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = event.notification.data?.url || './index.html#today';
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const client of list) {
      if ('focus' in client) { client.navigate(target); return client.focus(); }
    }
    return clients.openWindow ? clients.openWindow(target) : undefined;
  }));
});

self.addEventListener('push', event => {
  let data = {};
  try { data = event.data?.json() || {}; } catch (_) { data = { body: event.data?.text() || 'New schedule update' }; }
  event.waitUntil(self.registration.showNotification(data.title || 'IBB × Kichi Schedule', {
    body: data.body || 'There is a new event update.',
    icon: './icon-192.png', badge: './icon-64.png', tag: data.tag || 'kichi-update',
    data: { url: data.url || './index.html#today', eventId: data.eventId || '' }
  }));
});
