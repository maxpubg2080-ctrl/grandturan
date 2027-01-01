const CACHE_NAME = 'grandturan-crm-v4';
const APP_SHELL = [
  '/',
  '/manifest.json',
  '/favicon.ico',
  '/icons/favicon-32.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

const MEDIA_EXT_RE = /\.(?:jpe?g|png|webp|gif|svg|avif|mp4|webm|mov|m4v|mp3|wav|ogg|woff2?|ttf)$/i;

function isDevOrPreviewHost(hostname) {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.startsWith('ais-dev-') ||
    hostname.endsWith('.local')
  );
}

self.addEventListener('install', (event) => {
  if (isDevOrPreviewHost(self.location.hostname)) {
    self.skipWaiting();
    return;
  }
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const shouldPurgeAll = isDevOrPreviewHost(self.location.hostname);
      await Promise.all(
        keys
          .filter((k) => shouldPurgeAll || k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      );
      if (shouldPurgeAll) {
        await self.registration.unregister().catch(() => undefined);
      }
      await self.clients.claim();
      if (shouldPurgeAll && keys.length > 0) {
        const clients = await self.clients.matchAll({ type: 'window' }).catch(() => []);
        for (const client of clients) {
          if ('navigate' in client && client.url) {
            client.navigate(client.url).catch(() => undefined);
          }
        }
      }
    })()
  );
});

self.addEventListener('fetch', (event) => {
  if (isDevOrPreviewHost(self.location.hostname)) return;

  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept Vite dev modules, HMR endpoints, or heavy uploaded/background media.
  if (
    url.pathname === '/sw.js' ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/uploads/') ||
    url.searchParams.has('import') ||
    url.searchParams.has('t') ||
    MEDIA_EXT_RE.test(url.pathname)
  ) {
    return;
  }

  // Never cache auth or mutating endpoints; allow read-fallback only for lightweight JSON routes.
  if (url.pathname.startsWith('/api/')) {
    const isCacheableApi =
      url.pathname === '/api/dashboard' ||
      url.pathname === '/api/chats' ||
      url.pathname === '/api/i18n';
    if (!isCacheableApi) return;

    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then(
            (cached) =>
              cached ||
              new Response('{"offline":true}', {
                status: 503,
                headers: { 'Content-Type': 'application/json' },
              })
          )
        )
    );
    return;
  }

  // HTML navigation requests: network-first, fall back to cached shell only for navigations.
  const isNavigation =
    req.mode === 'navigate' ||
    (req.headers.get('accept') || '').includes('text/html');

  if (isNavigation) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('/')))
    );
    return;
  }

  // Other same-origin static assets: network-first, never fall back to index.html.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => undefined);
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
