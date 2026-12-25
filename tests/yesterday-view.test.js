import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { safeYesterdayMarkup, yesterdayMarkup } from "../src/features/agenda/yesterday-view.js";
import { escapeHtml } from "../src/ui/format.js";

// Regresión 0.9.2: «Ayer y resultados» se rompía con resultados de ayer
// porque yesterdayMarkup() hacía .map sobre el objeto
// { day, total, groups… } de yesterdayResultsByCompetition() en vez de
// sobre .groups («o.map is not a function») y la pantalla se quedaba en
// la vista anterior sin aviso. Datos ficticios; "ahora" fijo.
const NOW = Date.parse("2026-12-22T12:00:00Z"); // martes 13:00 en Madrid

const ev = (home, away, startTime, extra = {}) => ({
  id: `${home}-${away}-${startTime}`,
  providerId: "ficticio",
  sport: "football",
  competition: "LaLiga Hypermotion",
  title: `${home} vs ${away}`,
  home: { name: home },
  away: { name: away },
  startTime,
  status: "finished",
  score: { home: 0, away: 0 },
  ...extra
});

const eventMarkup = event =>
  `<article class="ficticio">${escapeHtml(event.home.name)} ${event.score.home}-${event.score.away} ${escapeHtml(event.away.name)}</article>`;

const YESTERDAY = [
  ev("Málaga CF", "Cádiz CF", "2026-12-21T20:00:00Z", { score: { home: 2, away: 1 } }),
  ev("Granada CF", "Almería", "2026-12-21T18:00:00Z", { score: { home: 0, away: 0 } }),
  ev("Real Madrid", "FC Barcelona", "2026-12-21T21:00:00Z",
    { competition: "LaLiga", score: { home: 1, away: 1 } }),
  // Hoy no es ayer: no debe salir en la primera sección.
  ev("Sevilla FC", "Real Betis", "2026-12-22T09:00:00Z", { score: { home: 1, away: 0 } })
];

test("regresión: render de «Ayer y resultados» con resultados de ayer usa .groups y no lanza", () => {
  const html = yesterdayMarkup({ events: YESTERDAY, now: NOW, eventMarkup, escapeHtml });
  assert.match(html, /Resultados de ayer/);
  assert.match(html, /<span class="section-note">3<\/span>/);
  assert.match(html, /LaLiga Hypermotion/);
  assert.match(html, /2 resultado\(s\)/);
  assert.match(html, /Málaga CF 2-1 Cádiz CF/);
  assert.match(html, /Real Madrid 1-1 FC Barcelona/);
  assert.match(html, /data-collapse-yesterday="ayer:2026-12-21:/);
  assert.match(html, /Últimos resultados por competición/);
  // El de hoy solo aparece en «últimos resultados», no como de ayer:
  // la sección de ayer va antes y contiene exactamente 3 tarjetas.
  const yesterdaySection = html.split("Últimos resultados por competición")[0];
  assert.equal((yesterdaySection.match(/class="ficticio"/g) || []).length, 3);
  assert.doesNotMatch(yesterdaySection, /Sevilla FC/);
});

test("regresión: grupo plegado de ayer se renderiza sin sus partidos", () => {
  const collapsedIds = ["ayer:2026-12-21:laliga-hypermotion"];
  const html = yesterdayMarkup({ events: YESTERDAY, now: NOW, collapsedIds, eventMarkup, escapeHtml });
  const yesterdaySection = html.split("Últimos resultados por competición")[0];
  assert.match(yesterdaySection, /aria-expanded="false"/);
  assert.doesNotMatch(yesterdaySection, /Málaga CF 2-1 Cádiz CF/);
  assert.match(yesterdaySection, /Real Madrid 1-1 FC Barcelona/);
});

test("regresión: sin resultados de ayer se declara el vacío, sin lanzar", () => {
  const html = yesterdayMarkup({ events: [], now: NOW, eventMarkup, escapeHtml });
  assert.match(html, /Sin resultados de ayer en la ventana cargada/);
  assert.match(html, /<span class="section-note">0<\/span>/);
});

test("regresión: si el render de la vista falla, el error es visible (nunca silencioso)", () => {
  const boom = () => { throw new Error("o.map is not a function"); };
  const html = safeYesterdayMarkup({ events: YESTERDAY, now: NOW, eventMarkup: boom, escapeHtml });
  assert.match(html, /role="alert"/);
  assert.match(html, /No se ha podido mostrar «Ayer y resultados»/);
  assert.match(html, /o\.map is not a function/);
});

test("0.10.0 (regresión 0.9.2): versión, SW v15 y cableado de la vista segura en main", async () => {
  const [main, pkg, sw] = await Promise.all([
    readFile(new URL("../src/main.js", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../public/sw.js", import.meta.url), "utf8")
  ]);
  assert.equal(JSON.parse(pkg).version, "0.10.0");
  assert.match(sw, /mi-tv-shell-v15/);
  assert.match(main, /section-note">0\.10\.0</);
  assert.match(main, /safeYesterdayMarkup\(/);
  assert.doesNotMatch(main, /yesterdayGroups\.map/);
});
