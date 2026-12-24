import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { upcomingByChannel } from "../src/features/extras/tanda2b-model.js";
import { getWatchOptions } from "../src/features/watch/watch-options.js";
import { parseM3U, MAX_M3U_CHANNELS } from "../src/features/watch/m3u-parser.js";
import { fetchWithTimeout } from "../src/data/providers/http-cache.js";
import { createBackup, importBackup } from "../src/features/extras/personal-model.js";
import { buildNews, publishDecision } from "../scripts/fetch-news.mjs";

// Preferencias ficticias tal como las guardaba la versión anterior:
// tema y texto grande entrecomillados como JSON, favoritos válidos y
// alguna clave con forma inesperada. Actualizar no debe perder ni romper.
test("actualización: preferencias ficticias de la versión anterior se conservan", async () => {
  const store = new Map(Object.entries({
    "mi-tv-theme-mode": JSON.stringify("light"),
    "mi-tv-text-size": JSON.stringify("large"),
    "mi-tv-theme": "light",
    "mi-tv:favorites:v1": JSON.stringify([
      { key: "team:1", id: "1", type: "team", name: "Equipo Ficticio" },
      { roto: true }
    ]),
    "mi-tv:alert-snapshot:v1": JSON.stringify({ no: "es lista" }),
    "mi-tv:alerted:v1": JSON.stringify(["a", 42, "b"])
  }));
  globalThis.localStorage = {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, String(value))
  };
  try {
    const prefs = await import("../src/core/local-storage.js?auditoria=091");
    assert.equal(prefs.readThemeMode(), "light");
    assert.equal(prefs.readTextSize(), "large");
    assert.deepEqual(prefs.getFavorites().map(f => f.name), ["Equipo Ficticio"]);
    assert.deepEqual(prefs.getAlertSnapshot(), []);
    assert.deepEqual(prefs.getAlerted(), ["a", "b"]);
    assert.deepEqual(prefs.readLocalObject("mi-tv:alert-snapshot:v1"), { no: "es lista" });
    assert.equal(prefs.readLocalBoolean("mi-tv-theme"), false);
  } finally {
    delete globalThis.localStorage;
  }
});

test("por canal: nunca encabeza un gratis bloqueado fuera de España", () => {
  const event = {
    status: "scheduled",
    startTime: new Date(Date.now() + 86_400_000).toISOString(),
    competition: "LaLiga EA Sports", sport: "football",
    home: { name: "Local" }, away: { name: "Visitante" }
  };
  const groups = upcomingByChannel([event], getWatchOptions);
  assert.ok(groups.length >= 1);
  for (const group of groups) {
    assert.notEqual(group.channel, "CazéTV");
    assert.notEqual(group.channel, "SportyTV");
    assert.doesNotMatch(group.access, /^gratis$/);
  }
});

test("robot: una fuente sin titulares no cuenta para el mínimo de 3", () => {
  const decision = publishDecision({
    sources: [
      { status: "ok", items: 8 },
      { status: "ok", items: 4 },
      { status: "ok", items: 0 },
      { status: "fallback", items: 0 }
    ],
    items: Array.from({ length: 12 })
  });
  assert.equal(decision.okSources, 2);
  assert.equal(decision.publish, false);
});

test("robot: imágenes http no se publican (la CSP las bloquearía)", () => {
  const now = Date.parse("2026-12-24T12:00:00Z");
  const doc = buildNews([{
    feed: { name: "Prueba", cap: 20, urls: ["https://example.com/rss"] },
    status: "fulfilled",
    usedUrl: "https://example.com/rss",
    value: [
      { title: "Con imagen http", url: "https://example.com/1", date: "2026-12-24T11:00:00Z", description: "", image: "http://example.com/a.jpg" },
      { title: "Con imagen https", url: "https://example.com/2", date: "2026-12-24T11:30:00Z", description: "", image: "https://example.com/b.jpg" }
    ]
  }], now);
  assert.equal(doc.items.find(item => item.title === "Con imagen http").imageUrl, null);
  assert.equal(doc.items[0].imageUrl, "https://example.com/b.jpg");
});

test("M3U gigante se recorta con aviso, no cuelga la app", () => {
  const lines = ["#EXTM3U"];
  for (let i = 0; i < MAX_M3U_CHANNELS + 25; i++) {
    lines.push(`#EXTINF:-1 group-title="G",Canal ${i}`, `https://example.com/${i}.m3u8`);
  }
  const parsed = parseM3U(lines.join("\n"));
  assert.equal(parsed.channels.length, MAX_M3U_CHANNELS);
  assert.equal(parsed.truncated, 25);
});

test("fetchWithTimeout corta una fuente que no responde", async () => {
  const never = (url, options) => new Promise((resolve, reject) => {
    options.signal.addEventListener("abort", () => reject(options.signal.reason));
  });
  await assert.rejects(
    fetchWithTimeout("https://example.com/", {}, 30, never),
    /tardó más/
  );
});

test("copia: el modo de tema viaja en la exportación e importación", () => {
  const text = JSON.stringify(createBackup({
    favorites: [], favoriteCompetitions: [], porra: {}, quizHistory: [],
    savedItems: [], stadiumVisits: [],
    settings: { theme: "dark", themeMode: "auto", textSize: "large", homeOrder: [], alertsEnabled: true }
  }));
  const data = importBackup(text);
  assert.equal(data.settings.themeMode, "auto");
  assert.equal(data.settings.alertsEnabled, true);
});

test("CSP: frame-src solo portales oficiales de radio, sin https genérico", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const frameSrc = html.match(/frame-src (https:[^;]+);/)?.[1] || "";
  assert.doesNotMatch(frameSrc, /(^|\s)https:(\s|$)/);
  assert.match(frameSrc, /https:\/\/www\.rtve\.es/);
  assert.match(frameSrc, /https:\/\/www\.canalsur\.es/);
});

test("SW v14: no cachea titulares y reclama clientes dentro de waitUntil", async () => {
  const sw = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
  assert.match(sw, /mi-tv-shell-v14/);
  assert.match(sw, /isNews/);
  assert.match(sw, /await self\.clients\.claim\(\)/);
  assert.match(sw, /NAVIGATION_TIMEOUT_MS/);
  assert.match(sw, /Promise\.allSettled\(OPTIONAL_SHELL/);
});

test("tema claro: variables de texto/superficie definidas en ambos temas", async () => {
  const css = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
  assert.match(css, /:root \{ --text:#f4f7fb/);
  assert.match(css, /html\[data-theme="light"\] \{ --text:#16202e/);
  assert.match(css, /html\[data-theme="light"\] \.watch-source-description \{ color:#24344a; \}/);
});
