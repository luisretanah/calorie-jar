// Offline: every version is stored whole and served from the phone, so the app
// opens at once in a cellar or a supermarket. A new version is fetched in the
// background and is there the next time the app is opened.
const VERSION = 'calorie-jar-24c94ded86';
const FILES = ['./', 'index.html', 'app.css', 'core.js', 'art.js', 'app.js', 'foods.json', 'more.json', 'shop.json', 'recipes.json', 'manifest.webmanifest',
  'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => (k.startsWith('calorie-jar-') || k.startsWith('carafe-')) && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(req.mode === 'navigate' ? './' : req, { ignoreSearch: true })).then(r => r || fetch(req)));
});
