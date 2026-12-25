// Mi-TV 0.12.0 · Tanda 3 (ítems 6 y 7): mapa de estadios desde Marbella y
// entradas oficiales de más clubes. Coordenadas y portales verificados el
// 2026-12-25; las distancias esperadas son el haversine calculado, no
// kilómetros por carretera.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  TANDA3_VERIFIED_AT, MARBELLA_REFERENCE, STADIUMS, STADIUM_DISTANCE_NOTE,
  TICKETS_NOTE, TICKETS_UNVERIFIED, TICKET_CLUBS_COUNT,
  straightLineKm, formatKm, stadiumRouteLinks, stadiumsByDistance,
  officialTicketsForClub, officialTicketsForEvent
} from "../src/features/extras/tanda3-2026-model.js";

test("ítem 6: 15 recintos con coordenadas válidas y origen Marbella declarado", () => {
  assert.equal(STADIUMS.length, 15);
  assert.equal(TANDA3_VERIFIED_AT, "2026-12-25");
  assert.deepEqual([MARBELLA_REFERENCE.lat, MARBELLA_REFERENCE.lon], [36.511364, -4.883442]);
  for (const s of STADIUMS) {
    assert.ok(s.lat > 35 && s.lat < 44.5, s.stadium);
    assert.ok(s.lon > -10 && s.lon < 4, s.stadium);
    assert.ok(s.club && s.city && s.stadium);
  }
  assert.match(STADIUM_DISTANCE_NOTE, /en línea recta/);
  assert.match(STADIUM_DISTANCE_NOTE, /No son kilómetros por carretera/);
  assert.match(STADIUM_DISTANCE_NOTE, /provisionales/);
});

test("ítem 6: distancias en línea recta calculadas y orden de cercanía", () => {
  const items = stadiumsByDistance();
  assert.equal(items.length, 15);
  for (let i = 1; i < items.length; i++) assert.ok(items[i].km >= items[i - 1].km);
  const byId = Object.fromEntries(items.map(i => [i.id, i]));
  assert.equal(byId.banus.kmLabel, "6,0 km");
  assert.equal(byId.carpena.kmLabel, "42,3 km");
  assert.equal(byId.rosaleda.kmLabel, "47,7 km");
  assert.equal(byId.pizjuan.kmLabel, "136,9 km");
  assert.equal(byId.cartuja.kmLabel, "141,7 km");
  assert.equal(byId.campnou.kmLabel, "812,1 km");
  assert.equal(items[0].id, "banus");
  assert.equal(items[items.length - 1].id, "campnou");
  // haversine básico y formato
  assert.equal(straightLineKm(null, byId.rosaleda), null);
  assert.equal(straightLineKm(MARBELLA_REFERENCE, { lat: "x", lon: 0 }), null);
  assert.equal(formatKm(47.74), "47,7 km");
  assert.equal(formatKm(Number.NaN), null);
});

test("ítem 6: ruta enlazada a Mapas/Google con origen Marbella y destino recinto", () => {
  const rosaleda = STADIUMS.find(s => s.id === "rosaleda");
  const links = stadiumRouteLinks(rosaleda);
  assert.match(links.appleMaps, /^https:\/\/maps\.apple\.com\/\?saddr=36\.511364%2C-4\.883442&daddr=36\.73409%2C-4\.42642$/);
  assert.match(links.googleMaps, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&origin=36\.511364%2C-4\.883442&destination=36\.73409%2C-4\.42642$/);
  assert.equal(stadiumRouteLinks(null), null);
  assert.equal(stadiumRouteLinks({ lat: "norte", lon: 0 }), null);
  for (const item of stadiumsByDistance()) {
    assert.ok(item.route.appleMaps.startsWith("https://maps.apple.com/"), item.stadium);
    assert.ok(item.route.googleMaps.startsWith("https://www.google.com/maps/dir/"), item.stadium);
  }
});

test("ítem 6: sedes provisionales declaradas (Betis, Marbella FC, Camp Nou)", () => {
  const byId = Object.fromEntries(STADIUMS.map(s => [s.id, s]));
  assert.match(byId.cartuja.note, /provisional.*2025\/26.*Benito Villamarín/);
  assert.match(byId.banus.note, /provisional.*nuevo estadio/);
  assert.match(byId.campnou.note, /aforo parcial/);
  assert.match(byId.mestalla.note, /última temporada/);
});

test("ítem 7: 14 clubes con portal oficial verificado, solo dominios del club", () => {
  assert.equal(TICKET_CLUBS_COUNT, 14);
  const expected = {
    "Málaga CF": "https://entradas.malagacf.com/",
    "Unicaja": "https://venta.unicajabaloncesto.com/proximos-partidos",
    "Sevilla": "https://entradas.sevillafc.es/",
    "Real Betis": "https://www.realbetisbalompie.es/entradas/",
    "Cádiz": "https://entradas.cadizcf.com/",
    "Granada": "https://www.entradas.granadacf.es/",
    "Almería": "https://tickets.udalmeriasad.com/",
    "Córdoba": "https://entradas.cordobacf.com/",
    "Real Madrid": "https://www.realmadrid.com/es-ES/entradas",
    "Barcelona": "https://www.fcbarcelona.es/es/tickets/football",
    "Atlético Madrid": "https://atleticodemadrid.com/entradas",
    "Athletic Club": "https://www.athletic-club.eus/entradas/",
    "Real Sociedad": "https://ticketing.realsociedad.eus/",
    "Valencia": "https://entradas.valenciacf.com/"
  };
  for (const [name, url] of Object.entries(expected)) {
    const link = officialTicketsForClub(name);
    assert.ok(link, name);
    assert.equal(link.url, url, name);
    assert.equal(link.verifiedAt, "2026-12-25", name);
  }
  // Cada recinto con entradas enlaza el mismo portal verificado
  for (const s of STADIUMS) {
    if (s.ticketsUrl) assert.match(s.ticketsUrl, /^https:\/\//, s.club);
  }
  assert.equal(STADIUMS.filter(s => s.ticketsUrl).length, 14);
  assert.match(TICKETS_NOTE, /no vende entradas ni enlaza reventa/);
});

test("ítem 7: no verificados devuelven null declarado, sin falsos positivos", () => {
  assert.equal(officialTicketsForClub("Marbella FC"), null);
  assert.equal(officialTicketsForClub("Marbella"), null);
  assert.equal(TICKETS_UNVERIFIED.length, 1);
  assert.equal(TICKETS_UNVERIFIED[0].club, "Marbella FC");
  assert.match(TICKETS_UNVERIFIED[0].note, /Sin portal general oficial.*verificado/);
  // Filiales y nombres genéricos no heredan el portal del primer equipo
  for (const name of ["Sevilla Atlético", "Real Madrid Castilla", "FC Barcelona Atlètic",
    "Betis Deportivo", "Atlético", "Real", "Equipo Ejemplo FC", "", null, undefined]) {
    assert.equal(officialTicketsForClub(name), null, String(name));
  }
  // En el evento manda el local; el visitante no pone las entradas
  assert.equal(officialTicketsForEvent({ home: { name: "Granada" }, away: { name: "Real Madrid" } }).club, "Granada CF");
  assert.equal(officialTicketsForEvent({ home: { name: "Equipo Ejemplo FC" }, away: { name: "Sevilla" } }), null);
  assert.equal(officialTicketsForEvent(null), null);
});

test("UI 0.12.1: versión, SW v18, cableado tanda 3 y bug de direcciones corregido", async () => {
  const [main, sw, pkg, index] = await Promise.all([
    readFile(new URL("../src/main.js", import.meta.url), "utf8"),
    readFile(new URL("../public/sw.js", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../index.html", import.meta.url), "utf8")
  ]);
  assert.equal(JSON.parse(pkg).version, "0.12.1");
  assert.match(main, /const APP_VERSION = "0\.12\.1"/);
  assert.match(main, /section-note">0\.12\.1</);
  assert.match(sw, /mi-tv-shell-v18/);
  assert.match(main, /stadiumsHomeMarkup\(\)/);
  assert.match(main, /stadiumsMarkup\(\) \+ appearanceExtrasMarkup/);
  assert.match(main, /Mapa de estadios y entradas oficiales/);
  assert.match(main, /officialTicketsForEvent\(event\) \|\| officialTicketsLink\(event\)/);
  // Regresión: la ficha leía directions.apple/google y los botones nunca salían
  assert.match(main, /directions\?\.appleMaps/);
  assert.match(main, /directions\?\.googleMaps/);
  assert.doesNotMatch(main, /directions\?\.apple[^M]/);
  // Sin orígenes nuevos en la CSP: mapas y entradas son enlaces salientes
  assert.doesNotMatch(index, /maps\.apple\.com|google\.com\/maps/);
  // El robot de noticias no se toca en esta tanda
  assert.doesNotMatch(main, /fetch-news/);
});
