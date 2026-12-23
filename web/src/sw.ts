/**
 * Service worker — offline-first app shell.
 * __CACHE_PREFIX__, __CACHE_NAME__ and __PRECACHE__ are injected by build.mjs
 * (esbuild define), so every deploy gets a fresh cache and old ones are purged on
 * activate. The live app and the beta share one origin and therefore one
 * CacheStorage: each worker reads and deletes only caches with its own prefix.
 */
declare const __CACHE_PREFIX__: string;
declare const __CACHE_NAME__: string;
declare const __PRECACHE__: string[];

// Minimal SW typings (tsconfig uses the DOM lib; WebWorker lib would conflict).
interface ExtendableEvent extends Event {
  waitUntil(p: Promise<unknown>): void;
}
interface FetchEventLike extends ExtendableEvent {
  request: Request;
  respondWith(r: Promise<Response> | Response): void;
}
interface SWScope {
  skipWaiting(): Promise<void>;
  clients: { claim(): Promise<void> };
  addEventListener(type: string, listener: (event: never) => void): void;
}

const sw = self as unknown as SWScope;

// Own cache only: a global caches.match() could answer with the other app's files.
const fromCache = (key: Request | string): Promise<Response | undefined> =>
  caches.open(__CACHE_NAME__).then((cache) => cache.match(key));

sw.addEventListener('install', (event: ExtendableEvent) => {
  event.waitUntil(
    caches
      .open(__CACHE_NAME__)
      .then((cache) => cache.addAll(__PRECACHE__))
      .then(() => sw.skipWaiting()),
  );
});

sw.addEventListener('activate', (event: ExtendableEvent) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith(__CACHE_PREFIX__) && k !== __CACHE_NAME__).map((k) => caches.delete(k))),
      )
      .then(() => sw.clients.claim()),
  );
});

sw.addEventListener('fetch', (event: FetchEventLike) => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(location.origin)) return;

  // Navigations: network-first, so a new deploy is picked up as soon as the
  // device is online. Fall back to the cached shell only when offline.
  // (Cache-first here is what made deploys "stick" — the old page kept being
  // served from cache, pointing at the old hashed bundle.)
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => fromCache('./index.html').then((page) => page ?? Response.error())),
    );
    return;
  }

  // Hashed, immutable assets (JS/CSS/icons): cache-first for instant, offline loads.
  event.respondWith(fromCache(req).then((hit) => hit ?? fetch(req)));
});
