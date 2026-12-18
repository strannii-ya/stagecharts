'use strict';

// Change VERSION whenever a file in the application shell changes.
const VERSION = '1.1.1';
const SCOPE = new URL(self.registration.scope);
const PREFIX = 'stagecharts:' + encodeURIComponent(SCOPE.pathname) + ':shell:';
const CACHE = PREFIX + VERSION;
const FILES = [
  './', 'index.html', 'app.css', 'app.js', 'score.js', 'score.css',
  'bars.js', 'bars.css', 'exchange.js', 'manifest.webmanifest',
  'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'
].map(file => new URL(file, SCOPE).href);
const ROUTES = new Set(FILES);

self.addEventListener('install', event => {
  // addAll is atomic. An interrupted update leaves the current version intact.
  // Let open tabs finish with that version before activating a new one.
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(FILES.map(url => new Request(url, {cache: 'reload'})))
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith(PREFIX) && key !== CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  if (!ROUTES.has(url.href)) return;
  event.respondWith((async () => {
    const hit = await caches.match(url.href, {cacheName: CACHE});
    return hit || fetch(request);
  })());
});

self.addEventListener('message', event => {
  if (event.data !== 'CHECK_OFFLINE' || !event.ports[0]) return;
  const port = event.ports[0];
  event.waitUntil((async () => {
    let ready = false;
    try {
      const cache = await caches.open(CACHE);
      const found = new Set((await cache.keys()).map(item => item.url));
      ready = FILES.every(url => found.has(url));
    } finally {
      port.postMessage({ready, version: VERSION});
    }
  })());
});
