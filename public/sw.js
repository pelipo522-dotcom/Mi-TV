const CACHE_NAME = "mi-tv-shell-v10";
const scopeUrl = new URL(self.registration.scope);
const APP_SHELL = [
  new URL("./", scopeUrl).href,
  new URL("./index.html", scopeUrl).href,
  new URL("./manifest.webmanifest", scopeUrl).href,
  new URL("./icons/icon.svg", scopeUrl).href,
  new URL("./icons/icon-192.png", scopeUrl).href,
  new URL("./icons/icon-512.png", scopeUrl).href,
  new URL("./icons/icon-maskable-512.png", scopeUrl).href,
  new URL("./icons/apple-touch-icon.png", scopeUrl).href
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("mi-tv-shell-") && key !== CACHE_NAME).map(key => caches.delete(key))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  const appRoot = new URL("./", self.registration.scope);
  const fallback = new URL("./index.html", self.registration.scope).href;
  event.respondWith((async () => {
    try {
      const response = await fetch(event.request);
      // Cache only complete successful responses. Partial (Range) responses
      // cannot be stored with Cache.put and are commonly used by media players.
      if (response.status === 200 && !event.request.headers.has("range") && event.request.mode !== "navigate") {
        try {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(event.request, response.clone());
        } catch (error) {
          // A cache/quota failure must not break an otherwise valid network response.
          console.warn("No se pudo guardar el recurso en caché:", error);
        }
      }
      return response;
    } catch {
      const cached = await caches.match(event.request);
      if (cached) return cached;
      if (event.request.mode === "navigate" && url.origin === appRoot.origin) {
        const shell = await caches.match(fallback);
        if (shell) return shell;
      }
      return Response.error();
    }
  })());
});
