import test from "node:test";
import assert from "node:assert/strict";
import {
  buildEventIcs, buildWhatsAppText, buildWhatsAppUrl, countdownLabel,
  describeWatchOption, eventSummary
} from "../src/features/share/event-share.js";
import { getWatchOptions } from "../src/features/watch/watch-options.js";

const malagaBetis = {
  id: "401810000",
  providerId: "espn",
  sport: "football",
  competition: "LaLiga",
  title: "Málaga CF vs Real Betis",
  home: { name: "Málaga CF" },
  away: { name: "Real Betis" },
  startTime: "2026-12-20T20:00:00.000Z", // 21:00 en Madrid (CET)
  eventDate: "2026-12-20",
  status: "scheduled",
  venue: "Estadio La Rosaleda, Málaga",
  round: null,
  sourceUrl: null
};
const NOW = new Date("2026-12-19T10:00:00.000Z");

function unfold(ics) {
  return ics.replace(/\r\n /g, "");
}

test(".ics válido: estructura, UTC, UID estable, alarma de 30 min y fin estimado declarado", () => {
  const ics = buildEventIcs(malagaBetis, { now: NOW });
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  const flat = unfold(ics);
  assert.match(flat, /VERSION:2\.0/);
  assert.match(flat, /UID:mi-tv-espn-401810000@mi-tv/);
  assert.match(flat, /DTSTAMP:20261219T100000Z/);
  assert.match(flat, /DTSTART:20261220T200000Z/);
  // Fútbol: 120 minutos estimados, declarados en la descripción.
  assert.match(flat, /DTEND:20261220T220000Z/);
  assert.match(flat, /SUMMARY:Málaga CF vs Real Betis · LaLiga/);
  assert.match(flat, /LOCATION:Estadio La Rosaleda\\, Málaga/);
  assert.match(flat, /Hora de fin orientativa: Mi-TV estima 120 minutos/);
  assert.match(flat, /BEGIN:VALARM\r\nTRIGGER:-PT30M\r\nACTION:DISPLAY/);
  // UID estable entre generaciones.
  assert.equal(
    unfold(buildEventIcs(malagaBetis, { now: new Date() })).match(/UID:[^\r]+/)[0],
    "UID:mi-tv-espn-401810000@mi-tv"
  );
});

test(".ics escapa comas, punto y coma, barra invertida y saltos de línea", () => {
  const event = {
    ...malagaBetis,
    id: null,
    home: { name: "A, B; C\\D" },
    away: { name: "Visitante\ncon salto" },
    venue: "Pabellón; Norte, puerta 3"
  };
  const flat = unfold(buildEventIcs(event, { now: NOW }));
  assert.match(flat, /SUMMARY:A\\, B\\; C\\\\D vs Visitante\\ncon salto · LaLiga/);
  assert.match(flat, /LOCATION:Pabellón\\; Norte\\, puerta 3/);
  // Sin id también hay UID, y es el mismo en cada generación.
  const uid = flat.match(/UID:[^\r]+/)[0];
  assert.match(uid, /^UID:mi-tv-espn-[a-z0-9]+@mi-tv$/);
  assert.equal(unfold(buildEventIcs(event, { now: NOW })).match(/UID:[^\r]+/)[0], uid);
});

test(".ics pliega las líneas a 75 octetos como máximo, sin partir caracteres", () => {
  const event = {
    ...malagaBetis,
    home: { name: "Real Club Deportivo de la Coruña Sociedad Anónima Deportiva" },
    away: { name: "Unión Deportiva Las Palmas Sociedad Anónima Deportiva" },
    venue: "Estadio Municipal de Riazor, A Coruña, Galicia, España"
  };
  const ics = buildEventIcs(event, { now: NOW, watchOptions: getWatchOptions(event) });
  for (const line of ics.split("\r\n")) {
    assert.ok(new TextEncoder().encode(line).length <= 75, `línea de más de 75 octetos: ${line}`);
  }
  // Al desplegar se recupera el resumen completo.
  assert.match(unfold(ics), /SUMMARY:Real Club Deportivo de la Coruña Sociedad Anónima Deportiva vs Unión Deportiva Las Palmas Sociedad Anónima Deportiva · LaLiga/);
});

test(".ics con dónde verlo: pago declarado y «comprobar» sin prometer gratis", () => {
  const flat = unfold(buildEventIcs(malagaBetis, { now: NOW, watchOptions: getWatchOptions(malagaBetis) }));
  assert.match(flat, /Dónde verlo:/);
  assert.match(flat, /Movistar Plus\+ — de pago en España/);
  assert.match(flat, /DAZN \(partido en abierto de la jornada\) — comprobar/);
  assert.match(flat, /solo sería gratis si DAZN lo elige/);
  assert.match(flat, /CazéTV — gratis en Brasil\\, no disponible en España/);
  assert.doesNotMatch(flat, /— gratis en España/);
});

test(".ics sin hora de inicio lanza un error visible, no inventa una hora", () => {
  assert.throws(
    () => buildEventIcs({ ...malagaBetis, startTime: null, eventDate: "2026-12-20" }),
    /no tiene una hora de inicio confirmada/
  );
});

test(".ics respeta fin real, duración y alarma configurables y estado cancelado", () => {
  const withEnd = buildEventIcs(
    { ...malagaBetis, endTime: "2026-12-20T21:45:00.000Z" },
    { now: NOW, alarmMinutes: 0 }
  );
  assert.match(unfold(withEnd), /DTEND:20261220T214500Z/);
  assert.doesNotMatch(withEnd, /VALARM/);
  assert.doesNotMatch(unfold(withEnd), /Hora de fin orientativa/);

  const motogp = buildEventIcs(
    { ...malagaBetis, sport: "motogp", competition: "MotoGP" },
    { now: NOW, alarmMinutes: 15 }
  );
  assert.match(unfold(motogp), /DTEND:20261220T210000Z/); // 60 min por defecto
  assert.match(unfold(motogp), /TRIGGER:-PT15M/);

  const cancelled = buildEventIcs({ ...malagaBetis, status: "cancelled" }, { now: NOW });
  assert.match(unfold(cancelled), /STATUS:CANCELLED/);
});

test("WhatsApp: equipos, competición, fecha y hora en es-ES (Europe/Madrid) y dónde verlo", () => {
  const text = buildWhatsAppText(malagaBetis, getWatchOptions(malagaBetis));
  const lines = text.split("\n");
  assert.equal(lines[0], "Málaga CF vs Real Betis");
  assert.equal(lines[1], "LaLiga");
  assert.match(lines[2], /domingo, 20 de diciembre de 2026 · 21:00 \(hora peninsular\)/);
  assert.match(text, /Estadio La Rosaleda, Málaga/);
  assert.match(text, /Dónde verlo:/);
  assert.match(text, /• Movistar Plus\+ — de pago en España https:\/\/www\.movistarplus\.es\/deportes/);
  assert.match(text, /• DAZN \(partido en abierto de la jornada\) — comprobar/);
  assert.match(text, /• CazéTV — gratis en Brasil, no disponible en España/);
  assert.doesNotMatch(text, /— gratis en España/);
  // Resumen honesto breve en vez de la nota completa de getWatchOptions().
  assert.match(text, /Sin opción gratuita confirmada en España para este evento\./);
  assert.doesNotMatch(text, /información de territorio/);
  // La opción bloqueada no lleva enlace.
  assert.doesNotMatch(text.split("\n").find(line => line.includes("CazéTV")), /https?:/);
});

test("WhatsApp sin dónde verlo: se omite la sección; con lista vacía se declara", () => {
  const sinSeccion = buildWhatsAppText(malagaBetis);
  assert.doesNotMatch(sinSeccion, /Dónde verlo/);
  const vacio = buildWhatsAppText(malagaBetis, { options: [], note: "sin datos" });
  assert.match(vacio, /Dónde verlo: no consta una emisión oficial verificada/);
});

test("WhatsApp sin hora: fecha con hora por confirmar y resultado si finalizó", () => {
  const sinHora = buildWhatsAppText({ ...malagaBetis, startTime: null });
  assert.match(sinHora, /domingo, 20 de diciembre de 2026 · hora por confirmar/);
  const sinFecha = buildWhatsAppText({ ...malagaBetis, startTime: null, eventDate: null });
  assert.match(sinFecha, /Fecha y hora por confirmar/);
  const finished = buildWhatsAppText({
    ...malagaBetis, status: "finished", score: { home: 2, away: 1 }
  });
  assert.match(finished, /Resultado: 2-1/);
});

test("buildWhatsAppUrl codifica el texto y rechaza el texto vacío", () => {
  const url = buildWhatsAppUrl("Málaga CF vs Real Betis\n21:00 ¿vienes?");
  assert.ok(url.startsWith("https://wa.me/?text="));
  assert.equal(decodeURIComponent(url.slice("https://wa.me/?text=".length)),
    "Málaga CF vs Real Betis\n21:00 ¿vienes?");
  assert.throws(() => buildWhatsAppUrl("  "), /sin texto/);
});

test("describeWatchOption distingue gratis confirmado, comprobar y bloqueado", () => {
  assert.equal(describeWatchOption({
    service: "RTVE Play", accessType: "gratis", territory: "España", spainAccess: "si"
  }), "RTVE Play — gratis en España");
  assert.match(describeWatchOption({
    service: "UEFA.tv", accessType: "gratis", territory: "Internacional", spainAccess: "comprobar"
  }), /acceso desde España por comprobar/);
  assert.match(describeWatchOption({
    service: "UEFA.tv", accessType: "resumen", territory: "Internacional", spainAccess: "comprobar"
  }), /resúmenes, no el evento en directo/);
});

test("cuenta atrás en varios rangos y estados", () => {
  const at = iso => ({ ...malagaBetis, startTime: iso });
  const now = new Date("2026-12-19T10:00:00.000Z");
  assert.equal(countdownLabel(at("2026-12-21T13:00:00.000Z"), now), "en 2 días 3 h");
  assert.equal(countdownLabel(at("2026-12-20T10:00:00.000Z"), now), "en 1 día");
  assert.equal(countdownLabel(at("2026-12-20T11:00:00.000Z"), now), "en 1 día 1 h");
  assert.equal(countdownLabel(at("2026-12-19T15:30:00.000Z"), now), "en 5 h 30 min");
  assert.equal(countdownLabel(at("2026-12-19T13:00:00.000Z"), now), "en 3 h");
  assert.equal(countdownLabel(at("2026-12-19T10:45:00.000Z"), now), "en 45 min");
  assert.equal(countdownLabel(at("2026-12-19T10:00:30.000Z"), now), "en 1 min");
  assert.equal(countdownLabel(at("2026-12-19T10:00:00.000Z"), now), "¡Ahora!");
  assert.equal(countdownLabel({ ...at("2026-12-19T09:00:00.000Z"), status: "live" }, now), "¡Ahora!");
  assert.equal(countdownLabel({ ...at("2026-12-18T20:00:00.000Z"), status: "finished" }, now), "Finalizado");
  assert.equal(countdownLabel({ ...malagaBetis, status: "postponed" }, now), "Aplazado");
  assert.equal(countdownLabel({ ...malagaBetis, status: "cancelled" }, now), "Cancelado");
  assert.equal(countdownLabel({ ...malagaBetis, startTime: null }, now), "Hora por confirmar");
  // Hora pasada sin confirmación de la fuente: se declara, no se finge directo.
  assert.equal(countdownLabel(at("2026-12-19T09:00:00.000Z"), now), "Ya debería haber empezado");
});

test("eventSummary no duplica la competición si ya está en el título", () => {
  assert.equal(eventSummary(malagaBetis), "Málaga CF vs Real Betis · LaLiga");
  assert.equal(eventSummary({
    title: "Gran Premio de España", competition: "MotoGP", home: null, away: null
  }), "Gran Premio de España · MotoGP");
  assert.equal(eventSummary({
    title: "MotoGP: carrera", competition: "MotoGP", home: null, away: null
  }), "MotoGP: carrera");
});
