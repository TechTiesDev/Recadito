/* ─── RECADITO — Service Worker ──────────────────────────────────────── */

const CACHE_NAME = 'recadito-v1';

// Recursos a pre-cachear en la instalación
const PRECACHE_URLS = [
  '/',
  '/catalog',
  '/manifest.json',
];

// ── INSTALL ───────────────────────────────────────────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

// ── ACTIVATE ──────────────────────────────────────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// ── FETCH — Network First para API, Cache First para assets ───────────
self.addEventListener('fetch', (event) => {
  // Solo interceptar peticiones GET (CacheStorage no soporta POST, PUT, DELETE, etc.)
  if (event.request.method !== 'GET') {
    return;
  }

  const url = new URL(event.request.url);

  // API calls → siempre red (nunca cachear)
  if (url.pathname.startsWith('/api/')) {
    return; // dejar pasar sin interceptar
  }

  // Assets estáticos → Cache First
  if (
    event.request.destination === 'image' ||
    event.request.destination === 'font' ||
    event.request.destination === 'style' ||
    event.request.destination === 'script'
  ) {
    event.respondWith(
      caches.match(event.request).then(
        (cached) => cached ?? fetch(event.request)
      )
    );
    return;
  }

  // Páginas → Network First con fallback a cache
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
