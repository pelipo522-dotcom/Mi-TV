import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [manifestText, html, viteConfig, serviceWorker, main] = await Promise.all([
  readFile(new URL("../manifest.webmanifest", import.meta.url), "utf8"),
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
  assert.equal(manifest.icons[0].src, "./icons/icon.svg");
  assert.match(html, /href="\.\/manifest\.webmanifest"/);
  assert.match(html, /href="\.\/icons\/icon\.svg"/);
  assert.match(viteConfig, /base:\s*"\.\/"|base:\s*'\.\/'/);
  assert.match(main, /serviceWorker\.register\(new URL\("\.\/sw\.js", document\.baseURI\)\)/);
});

test("el service worker desplegado construye la caché desde su ámbito instalado", () => {
  assert.match(serviceWorker, /new URL\("\.\/", scopeUrl\)/);
  assert.match(serviceWorker, /new URL\("\.\/index\.html", scopeUrl\)/);
  assert.match(serviceWorker, /new URL\("\.\/manifest\.webmanifest", scopeUrl\)/);
  assert.match(serviceWorker, /new URL\("\.\/icons\/icon\.svg", scopeUrl\)/);
  assert.match(serviceWorker, /const CACHE_NAME = "mi-tv-shell-v2"/);
  assert.match(serviceWorker, /key\.startsWith\("mi-tv-shell-"\) && key !== CACHE_NAME/);
});

test("el service worker desplegado espera el guardado en caché y evita respuestas parciales", () => {
  assert.match(serviceWorker, /await cache\.put\(event\.request, response\.clone\(\)\)/);
  assert.match(serviceWorker, /response\.status === 200/);
  assert.match(serviceWorker, /!event\.request\.headers\.has\("range"\)/);
  assert.match(serviceWorker, /catch \(error\)/);
});

test("las listas IPTV del directorio se cargan dentro del reproductor sin copiar enlaces", () => {
  assert.match(main, /data-iptv-load/);
  assert.match(main, /fetch\(playlist\.url/);
  assert.match(main, /parseM3U\(text\)/);
  assert.match(main, /data-iptv-load=.*Cargar canales en Mi TV|Cargar canales en Mi TV/);
  assert.match(main, /data-iptv-clear/);
  assert.match(main, /video\.play\(\)\.catch/);
});
