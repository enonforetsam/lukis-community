// Lukis offline service worker. Template: site/publish.py fills in the version and integrity constants.
//
// Update model: every build of the editor gets a new VERSION (hash of editor.html), so this file
// changes whenever the editor does. The browser checks /sw.js on each visit and at most daily,
// installs the new worker in the background, and fetches /editor with the expected integrity hash.
// The new editor is cached under its own key and takes over at once; the open tab keeps running
// the old one until the person chooses Restart (the page shows an "updated" chip). Old caches are
// deleted on activate. The background-removal model cache (lukis-cutout-v1) is never deleted.
//
// Kill switch: to retire offline mode, deploy a /sw.js that deletes every cache
// (caches.keys().then(k => Promise.all(k.map(n => caches.delete(n))))), calls
// self.registration.unregister() and reloads its clients. Browsers pick it up on their next check.
const VERSION = '__VERSION__';
const INTEGRITY = '__INTEGRITY__';
const EDITOR_CACHE = 'lukis-editor-' + VERSION;
const CUTOUT_CACHE = 'lukis-cutout-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // If this fails (offline, or a stale CDN copy), install fails and the browser retries later.
      const res = await fetch('/editor', { cache: 'no-cache', integrity: INTEGRITY });
      if (!res.ok) throw new Error('Editor unavailable');
      await (await caches.open(EDITOR_CACHE)).put('/editor', res);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('lukis-editor-') && name !== EDITOR_CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

const cacheable = (res) => res.ok && res.status === 200 && res.type === 'basic';

async function editorPage(request) {
  const cached = await (await caches.open(EDITOR_CACHE)).match('/editor');
  return cached || fetch(request);
}

async function cutoutModel(request) {
  const cache = await caches.open(CUTOUT_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (cacheable(res)) await cache.put(request, res.clone());
  return res;
}

async function cutoutSmall(request) {
  const cache = await caches.open(CUTOUT_CACHE);
  try {
    const res = await fetch(request);
    if (cacheable(res)) await cache.put(request, res.clone());
    return res;
  } catch (e) {
    const hit = await cache.match(request);
    if (hit) return hit;
    throw e;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate' && /^\/editor\/?$/.test(url.pathname)) {
    event.respondWith(editorPage(request));
  } else if (/^\/cutout-v1\/(model-|vision)/.test(url.pathname)) {
    event.respondWith(cutoutModel(request));
  } else if (url.pathname.startsWith('/cutout-v1/')) {
    event.respondWith(cutoutSmall(request));
  }
});
