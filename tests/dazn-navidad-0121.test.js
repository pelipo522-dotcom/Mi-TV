// Mi-TV 0.12.2 · Aviso «gratis en DAZN con registro» Navidad 2026:
// Premier League 26/27/29/30-12 (jornadas 17 y 18) y Liga Endesa 27/30-12,
// verificado en DAZN/ACB, caducidad al terminar el día (Europe/Madrid).
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { getWatchOptions } from "../src/features/watch/watch-options.js";
import { watchOptionsMarkup } from "../src/features/watch/watch-options-view.js";
import { filterFreeInSpain } from "../src/features/agenda/today-model.js";

const BEFORE = { now: new Date("2026-12-25T22:00:00.000Z") };
const boxing = { competition: "Premier League", sport: "football", title: "Aston Villa vs Leeds United", startTime: "2026-12-26T12:30:00.000Z" };
const endesa27 = { competition: "Liga ACB", sport: "basketball", title: "Leyma Coruña vs Unicaja", startTime: "2026-12-27T15:30:00.000Z" };
const endesa30 = { competition: "Liga Endesa ACB", sport: "basketball", title: "Unicaja vs Monbus Obradoiro", startTime: "2026-12-30T20:00:00.000Z" };

test("Boxing Day 26-12: gratis en DAZN con registro, sin DAZN de pago a la vez", () => {
  const { options, note } = getWatchOptions(boxing, BEFORE);
  const promo = options[0];
  assert.equal(promo.service, "DAZN — gratis con registro");
  assert.equal(promo.accessType, "gratis");
  assert.equal(promo.spainAccess, "si");
  assert.equal(promo.registration, "si");
  assert.equal(promo.verifiedAt, "2026-12-26");
  assert.match(promo.url, /^https:\/\/www\.dazn\.com\//);
  assert.match(promo.note, /26, 27, 29 y 30-12-2026/);
  assert.equal(promo.expiresAt, "2026-12-26T22:59:59.000Z");
  assert.equal(options.some((o) => o.accessType === "pago"), false);
  assert.doesNotMatch(note, /No consta una opción gratuita/);
});

test("Liga Endesa 27 y 30-12: gratis en DAZN con registro según ACB", () => {
  for (const event of [endesa27, endesa30]) {
    const { options } = getWatchOptions(event, BEFORE);
    assert.equal(options[0].service, "DAZN — gratis con registro");
    assert.equal(options[0].accessType, "gratis");
    assert.equal(options[0].spainAccess, "si");
    assert.match(options[0].url, /^https:\/\/acb\.com\//);
    assert.match(options[0].note, /27 y del 30-12-2026/);
  }
});

test("Premier 27, 29 y 30-12: también gratis en DAZN con registro", () => {
  const dias = [
    ["2026-12-27T14:00:00.000Z", "Coventry City vs Chelsea"],
    ["2026-12-29T19:30:00.000Z", "Tottenham vs Brighton"],
    ["2026-12-30T20:15:00.000Z", "Aston Villa vs Liverpool"],
  ];
  for (const [startTime, title] of dias) {
    const { options } = getWatchOptions({ ...boxing, startTime, title }, BEFORE);
    assert.equal(options[0].service, "DAZN — gratis con registro", title);
    assert.equal(options[0].accessType, "gratis", title);
    assert.equal(options.some((o) => o.accessType === "pago"), false, title);
    assert.equal(options[0].expiresAt, `${startTime.slice(0, 10)}T22:59:59.000Z`, title);
  }
});

test("fuera de fecha no hay gratis: Premier 28/31-12 y Endesa 28-12 vuelven a pago", () => {
  for (const startTime of ["2026-12-28T14:00:00.000Z", "2026-12-31T14:00:00.000Z"]) {
    const pl = getWatchOptions({ ...boxing, startTime }, BEFORE);
    assert.equal(pl.options.some((o) => o.accessType === "gratis"), false, startTime);
  }
  const acb28 = getWatchOptions({ ...endesa27, startTime: "2026-12-28T15:30:00.000Z" }, BEFORE);
  assert.equal(acb28.options.some((o) => o.accessType === "gratis"), false);
  assert.equal(acb28.options[0].accessType, "pago");
});

test("caducidad: pasado el día del partido el aviso desaparece", () => {
  const after = getWatchOptions(boxing, { now: new Date("2026-12-27T10:00:00.000Z") });
  assert.equal(after.options.some((o) => o.accessType === "gratis"), false);
  assert.equal(after.options[0].id, "premier-league-dazn");
  const afterAcb = getWatchOptions(endesa30, { now: new Date("2026-12-31T10:00:00.000Z") });
  assert.equal(afterAcb.options.some((o) => o.accessType === "gratis"), false);
});

test("filtro Solo gratis en España incluye Boxing Day y Liga Endesa en fecha", () => {
  const pl29 = { ...boxing, title: "Tottenham vs Brighton", startTime: "2026-12-29T19:30:00.000Z" };
  const result = filterFreeInSpain([boxing, pl29, endesa27, endesa30],
    (e) => getWatchOptions(e, BEFORE));
  assert.equal(result.events.length, 4);
});

test("vista Dónde verlo muestra el aviso y su caducidad", () => {
  // La vista usa la fecha real; solo se comprueba estructura con un evento
  // sin promoción si hoy ya pasó, y el texto si la promoción sigue vigente.
  const html = watchOptionsMarkup(boxing);
  assert.match(html, /Dónde verlo/);
  if (Date.now() <= Date.parse("2026-12-26T22:59:59.000Z")) {
    assert.match(html, /gratis con registro/);
    assert.match(html, /aviso con caducidad: 2026-12-26/);
  }
});

test("UI 0.12.2: versión y SW v19", async () => {
  const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  const sw = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
  const main = await readFile(new URL("../src/main.js", import.meta.url), "utf8");
  assert.equal(pkg.version, "0.12.2");
  assert.match(sw, /mi-tv-shell-v19/);
  assert.match(main, /APP_VERSION = "0\.12\.2"/);
  assert.match(main, /gratis en DAZN con registro/);
});
