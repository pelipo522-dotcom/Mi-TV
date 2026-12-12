/**
 * Directorio de destinos oficiales.
 * El estado official valida al titular del portal, no la emisión concreta.
 * No se incrustan streams ni se garantiza disponibilidad territorial.
 */
export const watchSources = [
  {
    id: "rtve-deportes", name: "RTVE Play · Deportes", provider: "RTVE",
    kind: "video", sports: ["football","basketball","tennis","cycling","other"],
    country: "España", language: "Español",
    url: "https://www.rtve.es/play/videos/directo/deportes/",
    status: "official", access: "Acceso gratuito a contenidos disponibles",
    description: "Agenda deportiva y acceso a los directos publicados por RTVE.",
    limitation: "Los derechos y la disponibilidad cambian según competición y territorio."
  },
  {
    id: "teledeporte", name: "Teledeporte · Directo", provider: "RTVE",
    kind: "video", sports: ["football","basketball","tennis","cycling","other"],
    country: "España", language: "Español",
    url: "https://www.rtve.es/play/teledeporte/",
    status: "official", access: "Acceso gratuito a la señal disponible",
    description: "Canal deportivo de RTVE y su programación en directo.",
    limitation: "La programación cambia; no garantiza la emisión de un evento concreto."
  },
  {
    id: "rtve-directos", name: "RTVE Play · Todos los directos", provider: "RTVE",
    kind: "video", sports: ["football","basketball","tennis","cycling","other"],
    country: "España", language: "Español",
    url: "https://www.rtve.es/play/videos/directo/",
    status: "official", access: "Acceso gratuito a contenidos disponibles",
    description: "Listado general de canales y emisiones en directo; permite localizar la señal deportiva cuando esté programada.",
    limitation: "No es un canal exclusivamente deportivo."
  },
  {
    id: "uefa-tv", name: "UEFA.tv", provider: "UEFA",
    kind: "video", sports: ["football"],
    country: "Internacional", language: "Multilingüe",
    url: "https://www.uefa.tv/",
    status: "official", access: "Registro gratuito; acceso sujeto al contenido",
    description: "Plataforma oficial con resúmenes, archivo, programas y determinados directos de fútbol juvenil, femenino y fútbol sala, además de sorteos.",
    limitation: "Los partidos principales de las competiciones UEFA normalmente no se emiten aquí en directo. Algunos contenidos tienen restricciones territoriales."
  },
  {
    id: "olympics-channel", name: "Olympics · Vídeos y eventos", provider: "Comité Olímpico Internacional",
    kind: "video", sports: ["football","basketball","tennis","cycling","other"],
    country: "Internacional", language: "Español y otros idiomas",
    url: "https://olympics.com/es/",
    status: "official", access: "Contenidos digitales; condiciones según evento",
    description: "Portal olímpico oficial con vídeos, reportajes, series y cobertura de eventos deportivos seleccionados.",
    limitation: "No es un canal permanente con todos los deportes en directo; consulta la agenda y los derechos de cada evento."
  }
];

export function searchWatchSources({ query = "", sport = "all", kind = "all" } = {}) {
  const term = String(query).trim().toLocaleLowerCase("es");
  return watchSources.filter(source => {
    const matchesText = !term || [source.name, source.provider, source.description, source.country, source.sports.join(" "), source.access]
      .join(" ").toLocaleLowerCase("es").includes(term);
    const matchesSport = sport === "all" || source.sports.includes(sport);
    const matchesKind = kind === "all" || source.kind === kind;
    return matchesText && matchesSport && matchesKind;
  });
}
