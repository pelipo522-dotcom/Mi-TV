import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [manifestText, html, viteConfig, serviceWorker, main] = await Promise.all([
  readFile(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"),
  readFile(new URL("../index.html", import.meta.url), "utf8"),
  readFile(new URL("../vite.config.js", import.meta.url), "utf8"),
  // Validate the worker copied by Vite from public/, not an unused root-level file.
  readFile(new URL("../public/sw.js", import.meta.url), "utf8"),
  readFile(new URL("../src/main.js", import.meta.url), "utf8")
]);

test("PWA usa rutas relativas compatibles con GitHub Pages", () => {
  const manifest = JSON.parse(manifestText);
  assert.equal(manifest.id, "./");
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  assert.ok(manifest.icons.some(icon => icon.src === "./icons/icon-192.png" && icon.sizes === "192x192"));
  assert.ok(manifest.icons.some(icon => icon.src === "./icons/icon-512.png" && icon.sizes === "512x512"));
  assert.ok(manifest.icons.some(icon => icon.src === "./icons/icon-maskable-512.png" && icon.purpose === "maskable"));
  assert.match(html, /href="\.\/manifest\.webmanifest"/);
  assert.match(html, /href="\.\/icons\/icon\.svg"/);
  assert.match(html, /rel="apple-touch-icon" href="\.\/icons\/apple-touch-icon\.png"/);
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /connect-src[^"]*https:\/\/site\.api\.espn\.com/);
  assert.match(html, /connect-src[^"]*https:\/\/www\.tdtchannels\.com/);
  assert.doesNotMatch(html, /iptv-org/);
  assert.match(viteConfig, /base:\s*"\.\/"|base:\s*'\.\/'/);
  assert.match(main, /serviceWorker\.register\(new URL\("\.\/sw\.js", document\.baseURI\)\)/);
});

test("el service worker desplegado construye la caché desde su ámbito instalado", () => {
  assert.match(serviceWorker, /new URL\("\.\/", scopeUrl\)/);
  assert.match(serviceWorker, /new URL\("\.\/index\.html", scopeUrl\)/);
  assert.match(serviceWorker, /new URL\("\.\/manifest\.webmanifest", scopeUrl\)/);
  assert.match(serviceWorker, /new URL\("\.\/icons\/icon\.svg", scopeUrl\)/);
  assert.match(serviceWorker, /new URL\("\.\/icons\/icon-192\.png", scopeUrl\)/);
  assert.match(serviceWorker, /new URL\("\.\/icons\/apple-touch-icon\.png", scopeUrl\)/);
  assert.match(serviceWorker, /const CACHE_NAME = "mi-tv-shell-v16"/);
  assert.match(serviceWorker, /key\.startsWith\("mi-tv-shell-"\) && key !== CACHE_NAME/);
});

test("el service worker desplegado espera el guardado en caché y evita respuestas parciales", () => {
  assert.match(serviceWorker, /await cache\.put\(event\.request, response\.clone\(\)\)/);
  assert.match(serviceWorker, /response\.status === 200/);
  assert.match(serviceWorker, /!event\.request\.headers\.has\("range"\)/);
  assert.match(serviceWorker, /catch \(error\)/);
});

test("la lista en abierto muestra el directorio de canales y nunca reproducen automáticamente", () => {
  assert.match(main, /data-iptv-load/);
  assert.match(main, /fetchWithTimeout\(playlist\.url/);
  assert.match(main, /parseM3U\(text\)/);
  assert.match(main, /Cargar canales en Mi TV/);
  assert.match(main, /class="iptv-channel-list"/);
  assert.match(main, /class="iptv-channel-group"/);
  assert.match(main, /groups\.size/);
  assert.match(main, /Canales por grupo/);
  assert.match(main, /groupIndex===0\?"open":""/);
  assert.match(main, /data-iptv-channel=/);
  assert.match(main, /Seleccionar/);
  assert.match(main, /Tras seleccionar un canal, tendrás que pulsar ▶ en el reproductor/);
  const channelHandler = main.slice(main.indexOf('app.querySelectorAll("[data-iptv-channel]")'), main.indexOf('app.querySelector("[data-iptv-clear]")'));
  assert.match(channelHandler, /state\.videoUrl=channel\.url/);
  assert.doesNotMatch(channelHandler, /\.play\(/);
});

test("Inicio no promete nada en desarrollo: la experiencia Mi TV está cerrada", () => {
  assert.doesNotMatch(main, /EN DESARROLLO|Estamos preparando|Estamos ampliando|Mi TV AI|placeholderView/);
  assert.match(main, /YA EN MI TV/);
  assert.match(main, /La experiencia Mi TV/);
  assert.doesNotMatch(main, /sincronización automática aún no está implementada/);
  assert.match(main, /no puede medir el desfase real entre vídeo y radio/);
});
