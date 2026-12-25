import test from "node:test";
import assert from "node:assert/strict";
import { watchOptionRules, getWatchOptions } from "../src/features/watch/watch-options.js";

const ACCESS_TYPES = new Set(["gratis", "pago", "resumen", "diferido", "comprobar"]);
const SPAIN_ACCESS = new Set(["si", "comprobar", "no"]);
const REGISTRATION = new Set(["si", "no", "comprobar"]);
const SOURCE_TYPES = new Set(["oficial", "tercero"]);

test("LaLiga EA Sports: pago en España, abierto de DAZN solo a comprobar y bloqueados informativos", () => {
  const { options, note } = getWatchOptions({
    competition: "LaLiga EA Sports",
    title: "Málaga CF vs Real Betis",
    sport: "football",
  });

  const movistar = options.find((item) => item.service === "Movistar Plus+");
  assert.equal(movistar.accessType, "pago");
  assert.equal(movistar.spainAccess, "si");
  assert.equal(movistar.url, "https://www.movistarplus.es/deportes");

  const daznPago = options.find((item) => item.id === "laliga-dazn");
  assert.equal(daznPago.accessType, "pago");
  assert.equal(daznPago.spainAccess, "si");
  assert.equal(daznPago.url, "https://www.dazn.com/es-ES/home");

  // Ningún partido concreto de LaLiga se marca como gratis en España.
  assert.equal(
    options.some((item) => item.accessType === "gratis" && item.spainAccess !== "no"),
    false,
  );

  const daznAbierto = options.find((item) => item.id === "laliga-dazn-abierto-comprobar");
  assert.equal(daznAbierto.accessType, "comprobar");
  assert.equal(daznAbierto.spainAccess, "comprobar");
  assert.match(daznAbierto.note, /solo sería gratis si DAZN lo elige/);

  const caze = options.find((item) => item.service === "CazéTV");
  assert.equal(caze.accessType, "gratis");
  assert.equal(caze.territory, "Brasil");
  assert.equal(caze.spainAccess, "no");
  assert.equal(caze.url, null);
  assert.equal(caze.recommended, false);
  assert.match(caze.note, /Gratis en Brasil, no disponible en España/);

  const sporty = options.find((item) => item.service === "SportyTV");
  assert.equal(sporty.spainAccess, "no");
  assert.equal(sporty.url, null);
  assert.equal(sporty.recommended, false);

  assert.match(
    note,
    /Fuente oficial\. Gratis en el territorio indicado; la disponibilidad en España puede variar por derechos\./,
  );
  assert.match(note, /No consta una opción gratuita en directo confirmada en España/);
});

test("Champions League: pago en España y UEFA.tv solo como resumen, nunca directo gratis", () => {
  const { options, note } = getWatchOptions({
    competition: "UEFA Champions League",
    title: "Real Madrid vs Manchester City",
    sport: "football",
  });

  const movistar = options.find((item) => item.service === "Movistar Plus+");
  assert.equal(movistar.accessType, "pago");
  assert.equal(movistar.spainAccess, "si");

  const uefa = options.find((item) => item.service === "UEFA.tv");
  assert.equal(uefa.accessType, "resumen");
  assert.match(uefa.note, /no es el partido sénior en directo/);

  assert.equal(options.some((item) => item.accessType === "gratis"), false);
  assert.match(note, /No consta una opción gratuita en directo confirmada en España/);
});

test("Copa del Rey: RTVE a comprobar porque solo emite partidos seleccionados", () => {
  const { options } = getWatchOptions({
    competition: "Copa del Rey",
    title: "Málaga CF vs Sevilla FC",
    sport: "Fútbol",
  });

  const rtve = options.find((item) => item.service.includes("RTVE"));
  assert.ok(rtve);
  assert.equal(rtve.accessType, "comprobar");
  assert.equal(rtve.spainAccess, "comprobar");
  assert.match(rtve.note, /partidos seleccionados/);
  assert.match(rtve.note, /no todos/);
  assert.equal(options.some((item) => item.accessType === "gratis"), false);
});

test("LaLiga Hypermotion: sin gratis confirmado y pago solo vía operadores a comprobar", () => {
  const { options, note } = getWatchOptions({
    competition: "LaLiga Hypermotion",
    title: "Málaga CF vs Cádiz CF",
    sport: "football",
  });

  assert.ok(options.length > 0);
  assert.equal(options.some((item) => item.accessType === "gratis"), false);
  assert.equal(
    options.some((item) => item.accessType === "pago" && item.spainAccess === "si"),
    false,
  );
  assert.ok(options.every((item) => item.accessType === "comprobar"));
  assert.match(note, /No consta un partido gratis nacional verificado/);
});

test("competición desconocida: sin opciones y nota honesta, sin inventar", () => {
  const { options, note } = getWatchOptions({
    competition: "Liga Regional Inventada",
    title: "Equipo A vs Equipo B",
    sport: "football",
  });

  assert.deepEqual(options, []);
  assert.match(note, /No consta una emisión oficial verificada para ese evento\/competición/);

  assert.deepEqual(getWatchOptions(null).options, []);
  assert.deepEqual(getWatchOptions({}).options, []);
  assert.deepEqual(getWatchOptions("").options, []);
});

test("Premier League no cae en LaLiga: DAZN de pago fuera de promoción", () => {
  const { options } = getWatchOptions({
    competition: "Premier League",
    title: "Arsenal vs Chelsea",
    sport: "football",
    startTime: "2026-12-19T15:00:00.000Z",
  }, { now: new Date("2026-12-19T10:00:00.000Z") });

  assert.equal(options.length, 1);
  assert.equal(options[0].id, "premier-league-dazn");
  assert.equal(options[0].accessType, "pago");
  assert.equal(options.some((item) => item.service.includes("LaLiga")), false);
});

test("UEFA Youth League: gratis en UEFA.tv con acceso en España a comprobar", () => {
  const { options, note } = getWatchOptions({
    competition: "UEFA Youth League",
    title: "Real Madrid Juvenil vs Inter Juvenil",
    sport: "football",
  });

  const uefa = options.find((item) => item.service === "UEFA.tv");
  assert.ok(uefa);
  assert.equal(uefa.accessType, "gratis");
  assert.equal(uefa.spainAccess, "comprobar");
  assert.equal(uefa.recommended, true);
  assert.match(
    note,
    /Fuente oficial\. Gratis en el territorio indicado; la disponibilidad en España puede variar por derechos\./,
  );
});

test("falsos positivos: Champions de baloncesto y Segunda genérica no afirman derechos", () => {
  assert.deepEqual(
    getWatchOptions({ competition: "Basketball Champions League", sport: "basketball" }).options,
    [],
  );
  assert.deepEqual(
    getWatchOptions({ competition: "Champions League", sport: "baloncesto" }).options,
    [],
  );
  assert.deepEqual(
    getWatchOptions({ competition: "Segunda División", title: "Equipo A vs Equipo B" }).options,
    [],
  );
  // Con contexto español sí es Hypermotion.
  assert.ok(
    getWatchOptions({ competition: "Segunda División de España" }).options.length > 0,
  );
});

test("estructura de campos, fechas y valores permitidos en todas las reglas", () => {
  assert.ok(Array.isArray(watchOptionRules));
  assert.ok(watchOptionRules.length >= 10);

  const ids = new Set();
  for (const rule of watchOptionRules) {
    assert.equal(typeof rule.id, "string");
    assert.ok(Array.isArray(rule.patterns) && rule.patterns.length > 0);
    assert.ok(Array.isArray(rule.options) && rule.options.length > 0);

    for (const item of rule.options) {
      assert.equal(typeof item.id, "string");
      assert.ok(!ids.has(item.id), `id duplicado: ${item.id}`);
      ids.add(item.id);

      assert.equal(typeof item.service, "string");
      assert.ok(item.service.length > 0);
      assert.ok(ACCESS_TYPES.has(item.accessType), `accessType no válido: ${item.accessType}`);
      assert.equal(typeof item.territory, "string");
      assert.ok(item.territory.length > 0);
      assert.ok(SPAIN_ACCESS.has(item.spainAccess), `spainAccess no válido: ${item.spainAccess}`);
      assert.ok(REGISTRATION.has(item.registration), `registration no válido: ${item.registration}`);
      assert.ok(item.url === null || item.url.startsWith("https://"), `url no válida: ${item.url}`);
      assert.match(item.verifiedAt, /^2026-12-(19|22)$/);
      assert.ok(SOURCE_TYPES.has(item.sourceType), `sourceType no válido: ${item.sourceType}`);
      assert.equal(typeof item.note, "string");
      assert.ok(item.note.length > 0);
      assert.equal(typeof item.recommended, "boolean");

      // Lo bloqueado desde España nunca lleva enlace ni se recomienda.
      if (item.spainAccess === "no") {
        assert.equal(item.url, null);
        assert.equal(item.recommended, false);
      }
    }
  }
});

test("getWatchOptions es pura: devuelve copias y no muta las reglas", () => {
  const first = getWatchOptions({ competition: "LaLiga EA Sports" });
  first.options[0].service = "Modificado";
  first.options[0].note = "Modificado";

  const second = getWatchOptions({ competition: "LaLiga EA Sports" });
  assert.notEqual(second.options[0].service, "Modificado");
  assert.notEqual(second.options[0].note, "Modificado");
});
