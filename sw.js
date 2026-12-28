const CACHE_NAME = 'hiacetrans-pwa-v3';
const STATIC_ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './js/config.js',
  './js/api.js',
  './js/ai-setup.js',
  './js/app.js',
  './manifest.json',
  './icons/icon.svg',
  './images/hiace-commuter.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.map((k) => (k !== CACHE_NAME ? caches.delete(k) : null)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Jangan pernah cache panggilan ke Google Apps Script atau API eksternal
  if (url.origin.includes('script.google.com') || url.origin.includes('script.googleusercontent.com') || event.request.method !== 'GET') {
    event.respondWith(fetch(event.request));
    return;
  }

  // Stale-while-revalidate untuk aset statis agar instan di HP
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((resp) => {
          if (resp && resp.status === 200 && url.origin === location.origin) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
          }
          return resp;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
