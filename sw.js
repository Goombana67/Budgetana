// Service worker : met l'appli en cache pour qu'elle marche hors ligne.
// Changer VERSION à chaque livraison (même valeur que js/version.js).
const VERSION = '3.0.0';
const CACHE = `budget-${VERSION}`;
const FICHIERS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/calculs.js',
  './js/donnees.js',
  './js/icones.js',
  './js/version.js',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  // Pas de skipWaiting automatique : l'appli propose « Recharger » à l'utilisateur.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((c) => c.startsWith('budget-') && c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then((cache) => cache.match(req, { ignoreSearch: true }).then((trouve) => {
      if (trouve) return trouve;
      if (req.mode === 'navigate') return cache.match('./index.html').then((r) => r || fetch(req));
      return fetch(req);
    })),
  );
});
