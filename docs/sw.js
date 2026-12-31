/* Vyutpatti Online Workbench — Offline Cache Service Worker */
const SHELL_CACHE = 'vyutpatti-shell-v11';
const DATA_CACHE = 'vyutpatti-webdata-v2';
const MAX_DATA_ENTRIES = 320;

const CORE_SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './mkpoli-tools.js',
  './study-time.js',
  './tangut-converter.js',
  './ud-syntax.js',
  './tangut-lexicon-core.js',
  './vyutpatti-citation.js',
  './tangut-synth.js',
  './manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(CORE_SHELL_ASSETS).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== DATA_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function trimCache(cacheName, maxItems) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxItems) return;
  const excess = keys.length - maxItems;
  for (let i = 0; i < excess; i++) {
    await cache.delete(keys[i]);
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const pathname = url.pathname;
  const isImmutableAsset =
    pathname.includes('/webdata/') ||
    pathname.includes('/fonts/') ||
    pathname.includes('/wasm/');

  if (isImmutableAsset) {
    // Cache-first for dictionary shards, webdata JSONs, fonts & WASM (offline philology access)
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const fresh = await fetch(req);
        if (fresh && fresh.ok) {
          cache.put(req, fresh.clone()).then(() => trimCache(DATA_CACHE, MAX_DATA_ENTRIES));
        }
        return fresh;
      }),
    );
    return;
  }

  // Stale-while-revalidate for HTML/CSS/JS shell assets
  event.respondWith(
    caches.open(SHELL_CACHE).then(async (cache) => {
      const hit = await cache.match(req);
      const networkPromise = fetch(req)
        .then((fresh) => {
          if (fresh && fresh.ok) {
            void cache.put(req, fresh.clone());
          }
          return fresh;
        })
        .catch(() => hit || new Response('Offline', { status: 503, statusText: 'Service Unavailable' }));
      if (hit) {
        event.waitUntil(networkPromise);
        return hit;
      }
      return networkPromise;
    }),
  );
});
