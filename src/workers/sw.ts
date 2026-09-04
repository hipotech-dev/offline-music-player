/// <reference lib="webworker" />
declare const self: ServiceWorkerGlobalScope;

/**
 * This service worker's only job is making the app shell (JS/CSS/HTML/
 * icons/fonts) available offline. The music library itself is never routed
 * through here — audio plays from Blob URLs backed by OPFS/IndexedDB (see
 * services/storage/audioBlobStore.ts), and metadata lives entirely in
 * IndexedDB. That split is deliberate: HTTP caches are the wrong tool for
 * a multi-GB local music library, and keeping this worker's cache scoped to
 * a few dozen small shell files keeps installs fast and updates predictable.
 *
 * vite-plugin-pwa (injectManifest strategy) replaces the line below with
 * the actual list of built files + content hashes at build time.
 */
const manifestEntries = (self.__WB_MANIFEST ?? []) as Array<{ url: string; revision: string | null }>;

function hashManifest(entries: Array<{ url: string; revision: string | null }>): string {
  const joined = entries.map((e) => `${e.url}:${e.revision ?? ''}`).join('|');
  let hash = 0;
  for (let i = 0; i < joined.length; i++) {
    hash = (hash << 5) - hash + joined.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

const CACHE_NAME = `music-app-shell-${hashManifest(manifestEntries)}`;
const PRECACHE_URLS = manifestEntries.map((e) => e.url);

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // addAll fails the whole install if any single asset 404s, which is
      // the right behavior here — a half-cached shell is worse than a
      // retried install on the next load.
      await cache.addAll(PRECACHE_URLS);
      // Don't force-activate immediately; let open tabs finish their
      // current session and pick up the update via the SKIP_WAITING
      // message from the update-available prompt (see App.tsx).
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith('music-app-shell-') && key !== CACHE_NAME).map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // never proxy cross-origin traffic

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;

      try {
        const response = await fetch(request);
        // Only cache successful, basic (same-origin, non-opaque) responses,
        // and only for navigations/shell-like requests — this worker is
        // intentionally not a general-purpose runtime cache.
        if (response.ok && response.type === 'basic' && request.mode === 'navigate') {
          await cache.put(request, response.clone());
        }
        return response;
      } catch (err) {
        // Offline and not precached: for navigations, fall back to the
        // cached app shell so refreshing while offline never shows the
        // browser's own "no internet" page.
        if (request.mode === 'navigate') {
          const shell = await cache.match('index.html');
          if (shell) return shell;
        }
        throw err;
      }
    })()
  );
});

export {};
