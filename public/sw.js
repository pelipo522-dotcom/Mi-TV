const CACHE_NAME = "mi-tv-shell-v13";
const scopeUrl = new URL(self.registration.scope);
// Núcleo imprescindible para arrancar sin red; los iconos son opcionales:
// si uno falla (404 transitorio de Pages), la instalación no debe caerse.
const CORE_SHELL = [
  new URL("./", scopeUrl).href,
  new URL("./index.html", scopeUrl).href,
  new URL("./manifest.webmanifest", scopeUrl).href
];
const OPTIONAL_SHELL = [
  new URL("./icons/icon.svg", scopeUrl).href,
  new URL("./icons/icon-192.png", scopeUrl).href,
  new URL("./icons/icon-512.png", scopeUrl).href,
  new URL("./icons/icon-maskable-512.png", scopeUrl).href,
  new URL("./icons/apple-touch-icon.png", scopeUrl).href
];
const APP_SHELL = [...CORE_SHELL, ...OPTIONAL_SHELL];
// Sin red o con red lentísima, la navegación no debe quedarse colgada:
// a los 3,5 s se sirve la carcasa guardada y la app avisa de las fuentes.
const NAVIGATION_TIMEOUT_MS = 3500;

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_SHELL);
    await Promise.allSettled(OPTIONAL_SHELL.map(url => cache.add(url)));
  })());
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith("mi-tv-shell-") && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  const appRoot = new URL("./", self.registration.scope);
  const fallback = new URL("./index.html", self.registration.scope).href;
  // Los titulares nunca se sirven de caché: un news.json viejo parecería
  // de hoy. Sin red, la sección de noticias declara el fallo.
  const isNews = url.pathname.endsWith("/news.json");
  event.respondWith((async () => {
    try {
      let response;
      if (event.request.mode === "navigate") {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), NAVIGATION_TIMEOUT_MS);
        try {
          response = await fetch(event.request.url, { signal: controller.signal, credentials: "same-origin" });
        } finally {
          clearTimeout(timer);
        }
      } else {
        response = await fetch(event.request);
      }
      // Cache only complete successful responses. Partial (Range) responses
      // cannot be stored with Cache.put and are commonly used by media players.
      if (!isNews && response.status === 200 && !event.request.headers.has("range") && event.request.mode !== "navigate") {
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
      if (!isNews) {
        const cached = await caches.match(event.request);
        if (cached) return cached;
      }
      if (event.request.mode === "navigate" && url.origin === appRoot.origin) {
        const shell = await caches.match(fallback);
        if (shell) return shell;
      }
      return Response.error();
    }
  })());
});
