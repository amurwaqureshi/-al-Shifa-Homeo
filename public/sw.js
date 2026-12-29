const CACHE_NAME = 'alshifa-shell-v1.3.0';
const IS_LOCALHOST =
  self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1';

const LOCAL_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

const CDN_SHELL_ASSETS = [
  'https://cdn.jsdelivr.net/npm/firebase@10.14.1/firebase-app-compat.js',
  'https://cdn.jsdelivr.net/npm/firebase@10.14.1/firebase-auth-compat.js',
  'https://cdn.jsdelivr.net/npm/firebase@10.14.1/firebase-firestore-compat.js',
  'https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.js',
  'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async cache => {
        await cache.addAll(LOCAL_SHELL_ASSETS);
        // Cache external CDN assets resiliently so a single CDN hiccup never aborts SW install
        await Promise.allSettled(
          CDN_SHELL_ASSETS.map(url =>
            fetch(url, { mode: 'cors' })
              .then(res => (res && res.ok ? cache.put(url, res) : null))
              .catch(() => null)
          )
        );
      })
      .then(() => self.skipWaiting())
  );
});

// Purge legacy caches immediately on activation so nothing stale stays stuck
self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function matchWithIndexFallback(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  if (request.mode === 'navigate') {
    const indexRes = await caches.match('/index.html');
    if (indexRes) return indexRes;
  }
  return new Response('Offline', { status: 503, statusText: 'Offline' });
}

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // Allow Google Fonts stylesheets & font binaries to be cached for offline Urdu/English typography
  const isGoogleFonts =
    url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';

  if (
    !isGoogleFonts &&
    (url.hostname.includes('googleapis.com') ||
      url.hostname.includes('firebaseapp.com') ||
      url.hostname.includes('google.com'))
  ) {
    return;
  }

  if (IS_LOCALHOST && url.origin === self.location.origin) {
    event.respondWith(
      fetch(event.request).catch(() => matchWithIndexFallback(event.request))
    );
    return;
  }

  // Cache-first for immutable version-pinned CDN scripts & Vite content-hashed /assets/* bundles (fast 3G/offline loads)
  const isImmutableAsset =
    url.hostname === 'cdn.jsdelivr.net' ||
    (url.origin === self.location.origin && url.pathname.startsWith('/assets/'));

  if (isImmutableAsset) {
    event.respondWith(
      caches.match(event.request).then(cached => {
        if (cached) return cached;
        return fetch(event.request)
          .then(res => {
            if (res && res.status === 200) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
            }
            return res;
          })
          .catch(() => matchWithIndexFallback(event.request));
      })
    );
    return;
  }

  // Network-first for HTML navigation so updated deploys load immediately
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then(res => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
          }
          return res;
        })
        .catch(() => matchWithIndexFallback(event.request))
    );
    return;
  }

  // Stale-while-revalidate for static assets, icons, and Google Fonts
  event.respondWith(
    caches.match(event.request).then(cached => {
      const fetchPromise = fetch(event.request)
        .then(networkRes => {
          if (networkRes && (networkRes.status === 200 || networkRes.type === 'opaque')) {
            const clone = networkRes.clone();
            caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
          }
          return networkRes;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
