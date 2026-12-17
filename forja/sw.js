// Service worker: guarda la app en caché para que funcione sin conexión.
// Para publicar una actualización, cambia VERSION.
const VERSION = 'forja-v1.10.0';
const IMG_CACHE = 'forja-img-1'; // fotos de ejercicios: se conservan entre versiones
importScripts('./img/ex/list.js');
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './db.js',
  './exercises.js',
  './exercises-ek.js',
  './hevy-import.js',
  './coach.js',
  './native.js',
  './manifest.webmanifest',
  './icons/icon-v2.svg',
  './icons/icon-192-v2.png',
  './icons/icon-512-v2.png',
  './icons/icon-maskable-512-v2.png',
  './icons/apple-touch-icon-v2.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const core = await caches.open(VERSION);
    await core.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })));
    // Fotos: solo descarga las que falten. Si alguna falla, la app se instala igual.
    const imgs = await caches.open(IMG_CACHE);
    const list = self.FORJA_IMAGES || [];
    for (let i = 0; i < list.length; i += 8) {
      await Promise.allSettled(list.slice(i, i + 8).map(async (u) => {
        if (await imgs.match(u)) return;
        const r = await fetch(u);
        if (r.ok) await imgs.put(u, r);
      }));
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION && k !== IMG_CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (new URL(req.url).pathname.includes('/img/ex/')) {
    event.respondWith((async () => {
      const cache = await caches.open(IMG_CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch {
        return new Response('', { status: 504, statusText: 'Sin conexión' });
      }
    })());
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    if (req.mode === 'navigate') {
      return (await cache.match('./index.html')) || fetch(req);
    }
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      return await fetch(req);
    } catch {
      return new Response('', { status: 504, statusText: 'Sin conexión' });
    }
  })());
});
