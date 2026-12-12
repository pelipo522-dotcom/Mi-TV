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


/**
 * Emisoras españolas con páginas oficiales de escucha o programación.
 * Se enlaza la página del medio; no se extraen streams ni se garantiza
 * que haya narración de un encuentro concreto en ese momento.
 */
export const radioSources = [
  {
    id: "rne-audio", name: "RNE Audio · Tablero Deportivo", provider: "RTVE",
    scope: "Nacional", language: "Español",
    url: "https://www.rtve.es/play/radio/",
    description: "Radio Nacional y sus emisoras en directo; incluye Tablero Deportivo en su programación.",
    limitation: "La narración deportiva depende de la parrilla y de los derechos de cada competición."
  },
  {
    id: "canal-sur-radio", name: "Canal Sur Radio · La Gran Jugada", provider: "RTVA",
    scope: "Andalucía", language: "Español",
    url: "https://www.canalsur.es/radio/directo-radio/",
    description: "Radio pública andaluza. La Gran Jugada ofrece seguimiento del deporte andaluz y retransmisiones en su programación.",
    limitation: "El programa y los partidos narrados dependen del horario y de los derechos."
  },
  {
    id: "cadena-ser", name: "Cadena SER · Emisoras", provider: "PRISA",
    scope: "Nacional, autonómico y local", language: "Español",
    url: "https://cadenaser.com/ser/emisoras/",
    description: "Directorio oficial para elegir emisoras por comunidad autónoma y acceder a su programación local y deportiva.",
    limitation: "El contenido deportivo y las narraciones varían entre emisoras y franjas horarias."
  },
  {
    id: "onda-cero-marbella", name: "Onda Cero Marbella · Onda Deportiva", provider: "Atresmedia",
    scope: "Local · Marbella", language: "Español",
    url: "https://www.ondacero.es/emisoras/andalucia/marbella/",
    description: "Emisora local con directos, audios y espacios de actualidad deportiva de Marbella.",
    limitation: "No es una señal de narración continua de todos los partidos."
  },
  {
    id: "onda-cero-directo", name: "Onda Cero · Mi Radio", provider: "Atresmedia",
    scope: "Nacional y local", language: "Español",
    url: "https://www.ondacero.es/miradio/",
    description: "Acceso oficial a la escucha en directo, emisoras y programas como Radioestadio.",
    limitation: "La retransmisión deportiva depende de la programación y los derechos."
  }
];

export function searchRadioSources(query = "") {
  const term = String(query).trim().toLocaleLowerCase("es");
  return radioSources.filter(source => !term ||
    [source.name,source.provider,source.scope,source.language,source.description]
      .join(" ").toLocaleLowerCase("es").includes(term));
}
