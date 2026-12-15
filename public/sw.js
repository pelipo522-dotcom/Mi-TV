/* Service worker mínimo: activa nuevas versiones sin mantener tareas en segundo plano. */
self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});
