// Offline cache for the app shell. Bump VERSION on every deploy so phones pick up the new files.
const VERSION = 'daruma-1';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'tokens.css', 'base.css', 'icon.svg', 'manifest.webmanifest',
  'fonts/geist-latin.woff2', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Same-origin GETs come from the cache first; the Sheet backup (a cross-origin POST) is never touched.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
