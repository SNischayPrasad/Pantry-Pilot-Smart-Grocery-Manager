/* Pantry Pilot service worker
 * - Precaches the app shell
 * - /_next/static/*  → cache-first (immutable, hashed)
 * - page navigations → network-first, fall back to cached page, then cached "/"
 * - GET /api/*       → network-first, fall back to last cached response (offline list/pantry)
 * Mutations made offline are queued in IndexedDB by the page (lib/offline.ts), not here.
 */
const VERSION = 'pp-v2';
// Only static assets are precached; pages are cached as they are visited (network-first),
// so a new deploy never serves HTML from an older build.
const SHELL = ['/manifest.webmanifest', '/icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function networkFirst(req, fallbackUrl) {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req)) || (fallbackUrl && (await cache.match(fallbackUrl))) || new Response('Offline', { status: 503 });
  }
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;

  if (url.pathname.startsWith('/_next/static/')) {
    e.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((res) => {
      const copy = res.clone(); caches.open(VERSION).then((c) => c.put(request, copy)); return res;
    })));
    return;
  }
  if (url.pathname.startsWith('/api/')) { e.respondWith(networkFirst(request)); return; }
  if (request.mode === 'navigate') { e.respondWith(networkFirst(request, '/')); }
});
