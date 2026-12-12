/**
 * Directorio inicial de destinos oficiales.
 * Se enlazan portales/editoriales oficiales; nunca se incrustan streams ni se
 * afirma que un evento concreto esté disponible sin confirmación del titular.
 */
export const watchSources = [
  {
    id: "rtve-deportes",
    name: "RTVE Play · Deportes",
    provider: "RTVE",
    kind: "video",
    sports: ["football", "basketball", "tennis", "cycling", "other"],
    country: "España",
    language: "Español",
    url: "https://www.rtve.es/play/videos/directo/deportes/",
    status: "official",
    description: "Agenda editorial de emisiones deportivas y acceso a los directos publicados por RTVE.",
    limitation: "La disponibilidad depende de los derechos de cada competición y puede variar por territorio."
  },
  {
    id: "teledeporte",
    name: "Teledeporte · Directo",
    provider: "RTVE",
    kind: "video",
    sports: ["football", "basketball", "tennis", "cycling", "other"],
    country: "España",
    language: "Español",
    url: "https://www.rtve.es/play/teledeporte/",
    status: "official",
    description: "Canal deportivo de RTVE y su programación en directo.",
    limitation: "El canal puede emitir contenidos distintos según la programación y los derechos vigentes."
  },
  {
    id: "rtve-directos",
    name: "RTVE Play · Todos los directos",
    provider: "RTVE",
    kind: "video",
    sports: ["football", "basketball", "tennis", "cycling", "other"],
    country: "España",
    language: "Español",
    url: "https://www.rtve.es/play/videos/directo/",
    status: "official",
    description: "Listado general de canales y emisiones en directo; permite localizar la señal deportiva cuando esté programada.",
    limitation: "No es un canal exclusivamente deportivo."
  }
];

export function searchWatchSources({ query = "", sport = "all", kind = "all" } = {}) {
  const term = String(query).trim().toLocaleLowerCase("es");
  return watchSources.filter(source => {
    const matchesText = !term || [source.name, source.provider, source.description, source.country, source.sports.join(" ")]
      .join(" ").toLocaleLowerCase("es").includes(term);
    const matchesSport = sport === "all" || source.sports.includes(sport);
    const matchesKind = kind === "all" || source.kind === kind;
    return matchesText && matchesSport && matchesKind;
  });
}
