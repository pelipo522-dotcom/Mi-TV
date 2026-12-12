const CACHE_NAME = "mi-tv-shell-v2";
const scopeUrl = new URL(self.registration.scope);
const APP_SHELL = [
  new URL("./", scopeUrl).href,
  new URL("./index.html", scopeUrl).href,
  new URL("./manifest.webmanifest", scopeUrl).href,
  new URL("./icons/icon.svg", scopeUrl).href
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
  event.respondWith(
    fetch(event.request).then(response => {
      if (response.ok && event.request.mode !== "navigate") {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
      }
      return response;
    }).catch(() => caches.match(event.request).then(cached => {
      if (cached) return cached;
      if (event.request.mode === "navigate" && url.origin === appRoot.origin) {
        return caches.match(fallback);
      }
      return Response.error();
    }))
  );
});
