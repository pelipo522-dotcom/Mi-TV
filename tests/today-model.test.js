import test from "node:test";
import assert from "node:assert/strict";
import {
  eventsForDay, yesterdayResults, lastRoundByCompetition, filterFreeInSpain,
  localDayISO, addDaysISO
} from "../src/features/agenda/today-model.js";
import { getWatchOptions } from "../src/features/watch/watch-options.js";

const event = (competition, startTime, extra = {}) => ({
  competition,
  sport: "football",
  title: `${competition} partido`,
  home: { name: "Local" },
  away: { name: "Visitante" },
  startTime,
  eventDate: startTime ? startTime.slice(0, 10) : null,
  status: "scheduled",
  ...extra
});

// Sábado 2026-12-19 12:00 en Madrid.
const NOW = new Date("2026-12-19T11:00:00.000Z");

test("eventsForDay filtra por día local de Madrid y ordena por hora, sin hora al final", () => {
  const events = [
    event("LaLiga", "2026-12-19T20:00:00.000Z", { title: "Noche" }),
    // 23:30 UTC del 18 = 00:30 del 19 en Madrid: es de hoy aunque el
    // eventDate del proveedor diga 18.
    event("NBA", "2026-12-18T23:30:00.000Z", { title: "Madrugada", sport: "basketball" }),
    event("Serie A", "2026-12-19T11:00:00.000Z", { title: "Mediodía" }),
    event("LaLiga", null, { title: "Sin hora", eventDate: "2026-12-19" }),
    event("LaLiga", "2026-12-20T20:00:00.000Z", { title: "Mañana" })
  ];
  const today = eventsForDay(events, "2026-12-19");
  assert.deepEqual(today.map(item => item.title),
    ["Madrugada", "Mediodía", "Noche", "Sin hora"]);
  // No muta la lista de entrada.
  assert.equal(events[0].title, "Noche");
  assert.throws(() => eventsForDay(events, "19/12/2026"), /Fecha no válida/);
  assert.throws(() => eventsForDay(events, "2026-02-30"), /Fecha no válida/);
});

test("yesterdayResults: solo finalizados de ayer en hora de Madrid", () => {
  const events = [
    event("LaLiga", "2026-12-18T20:00:00.000Z", { title: "Ayer finalizado", status: "finished" }),
    // 23:30 UTC del 18 = 00:30 del 19 en Madrid: ya es de hoy, no de ayer.
    event("NBA", "2026-12-18T23:30:00.000Z", { title: "Madrugada de hoy", status: "finished", sport: "basketball" }),
    // Pasado pero sin confirmar por la fuente: no se presenta como resultado.
    event("Liga Endesa ACB", "2026-12-18T19:00:00.000Z", { title: "Ayer sin confirmar", status: "unknown", sport: "basketball" }),
    event("LaLiga", "2026-12-17T20:00:00.000Z", { title: "Anteayer", status: "finished" }),
    event("LaLiga", "2026-12-19T20:00:00.000Z", { title: "Hoy", status: "scheduled" })
  ];
  assert.deepEqual(yesterdayResults(events, NOW).map(item => item.title), ["Ayer finalizado"]);
});

test("yesterdayResults cruza el cambio de mes y de año", () => {
  const newYear = new Date("2027-01-01T11:00:00.000Z"); // 12:00 en Madrid
  const events = [
    event("Premier League", "2026-12-31T15:00:00.000Z", { title: "31 dic", status: "finished" }),
    event("Premier League", "2027-01-01T15:00:00.000Z", { title: "1 ene", status: "finished" })
  ];
  assert.deepEqual(yesterdayResults(events, newYear).map(item => item.title), ["31 dic"]);
  assert.equal(localDayISO(newYear), "2027-01-01");
  assert.equal(addDaysISO("2027-01-01", -1), "2026-12-31");
  assert.equal(addDaysISO("2026-03-01", -1), "2026-02-28");
});

test("lastRoundByCompetition agrupa finalizados, recientes primero, con tope por competición", () => {
  const laliga = Array.from({ length: 12 }, (_, index) =>
    event("LaLiga", `2026-12-${String(index + 1).padStart(2, "0")}T20:00:00.000Z`,
      { title: `LaLiga ${index + 1}`, status: "finished" }));
  const events = [
    ...laliga,
    event("Serie A", "2026-12-18T19:45:00.000Z", { title: "Serie A ayer", status: "finished" }),
    event("LaLiga", "2026-12-20T20:00:00.000Z", { title: "LaLiga futuro", status: "scheduled" }),
    event("NBA", "2026-12-18T00:00:00.000Z", { title: "NBA sin confirmar", status: "unknown", sport: "basketball" }),
    event(null, "2026-12-18T10:00:00.000Z", { title: "Sin competición", status: "finished" })
  ];
  const groups = lastRoundByCompetition(events);
  // LaLiga (prioridad 10) antes que Serie A; lo no indicado, al final.
  assert.deepEqual(groups.map(group => group.competition),
    ["LaLiga", "Serie A", "Competición no indicada"]);
  assert.equal(groups[0].events.length, 10); // tope por defecto
  assert.equal(groups[0].events[0].title, "LaLiga 12"); // más reciente primero
  assert.equal(groups[0].latestStartTime, "2026-12-12T20:00:00.000Z");
  assert.equal(lastRoundByCompetition(events, { perCompetition: 3 })[0].events.length, 3);
  assert.equal(lastRoundByCompetition(events, 2)[0].events.length, 2);
  assert.deepEqual(lastRoundByCompetition([]), []);
});

test("filterFreeInSpain: solo gratis confirmado en España; «comprobar» se cuenta aparte", () => {
  const confirmado = event("Competición X", "2026-12-19T18:00:00.000Z", { title: "Confirmado" });
  const aComprobar = event("Copa del Rey", "2026-12-19T20:00:00.000Z", { title: "A comprobar" });
  const gratisSinConfirmar = event("UEFA Youth League", "2026-12-19T16:00:00.000Z", { title: "Gratis sin confirmar" });
  const bloqueado = event("LaLiga", "2026-12-19T21:00:00.000Z", { title: "Bloqueado y pago" });
  const sinDatos = event("Competición desconocida", "2026-12-19T12:00:00.000Z", { title: "Sin datos" });

  const watchOptionsFor = item => {
    if (item === confirmado) {
      return { options: [{ service: "RTVE Play", accessType: "gratis", territory: "España", spainAccess: "si", recommended: true }] };
    }
    return getWatchOptions(item);
  };

  const result = filterFreeInSpain(
    [confirmado, aComprobar, gratisSinConfirmar, bloqueado, sinDatos],
    watchOptionsFor
  );
  assert.deepEqual(result.events.map(item => item.title), ["Confirmado"]);
  // Copa del Rey (comprobar) y Youth League (gratis con acceso a comprobar)
  // quedan fuera pero contados; LaLiga también tiene el abierto de DAZN a
  // comprobar, así que entra en el recuento aunque además sea de pago.
  assert.deepEqual(result.checkExcluded.map(item => item.title).sort(),
    ["A comprobar", "Bloqueado y pago", "Gratis sin confirmar"]);
  assert.equal(result.checkExcludedCount, 3);
  assert.equal(result.totalCount, 5);
});

test("filterFreeInSpain con el catálogo real: nada confirmado, todo a comprobar", () => {
  // Hecho del catálogo a 2026-12-19: no hay ninguna opción gratis con
  // spainAccess "si". Si algún día se verifica una, este test debe cambiar
  // a conciencia, no en silencio.
  const events = [
    event("LaLiga", "2026-12-19T20:00:00.000Z"),
    event("UEFA Champions League", "2026-12-19T20:00:00.000Z"),
    event("Copa del Rey", "2026-12-19T20:00:00.000Z"),
    event("UEFA Youth League", "2026-12-19T16:00:00.000Z")
  ];
  const result = filterFreeInSpain(events, item => getWatchOptions(item));
  assert.deepEqual(result.events, []);
  assert.equal(result.checkExcludedCount, 3); // LaLiga, Copa y Youth League; Champions no
});

test("filterFreeInSpain exige la función de opciones y acepta arrays directos", () => {
  assert.throws(() => filterFreeInSpain([], null), /watchOptionsFor/);
  const item = event("X", "2026-12-19T18:00:00.000Z");
  const result = filterFreeInSpain([item], () => [
    { service: "CazéTV", accessType: "gratis", territory: "Brasil", spainAccess: "no", recommended: false }
  ]);
  assert.deepEqual(result.events, []);
  assert.equal(result.checkExcludedCount, 0); // bloqueado no es «comprobar»
});
