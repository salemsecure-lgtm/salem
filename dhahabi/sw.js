// ذهبي — service worker: app shell available offline; price APIs are never cached here.
const V = 'dhahabi-05cceeeb';
const SHELL = ['./', './index.html', './styles.css', './app.js', './manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png',
  './fonts/ar-400.woff2', './fonts/ar-500.woff2', './fonts/ar-600.woff2', './fonts/ar-700.woff2',
  './fonts/la-400.woff2', './fonts/la-500.woff2', './fonts/la-600.woff2', './fonts/la-700.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
});
