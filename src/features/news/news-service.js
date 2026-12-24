import { fetchWithTimeout } from "../../data/providers/http-cache.js";

/**
 * Noticias deportivas de prensa española. La PWA lee news.json del mismo
 * origen; lo genera un robot de GitHub Actions desde los RSS públicos de
 * Marca, AS, Mundo Deportivo, Diario Sur y Málaga Hoy. Sin proxies en la
 * CSP y sin scraping: solo titulares con atribución y enlace al medio.
 * Si el robot aún no ha publicado, la sección lo dice, no inventa nada.
 */
export function parseNews(data) {
  const items = Array.isArray(data?.items) ? data.items : [];
  const clean = items
    .filter(item => item && typeof item.title === "string" && item.title.trim()
      && typeof item.url === "string" && /^https:\/\//.test(item.url)
      && typeof item.source === "string" && item.source.trim())
    .map(item => ({
      title: item.title.trim(),
      url: item.url,
      source: item.source.trim(),
      // Sección deportiva declarada por el robot (solo feeds de un deporte,
      // p. ej. AS Motor). Un news.json antiguo no la trae: queda null y la
      // clasificación cae a la fuente y las palabras clave, sin romperse.
      section: ["futbol", "baloncesto", "motor", "tenis"].includes(item.section)
        ? item.section : null,
      publishedAt: item.publishedAt && !Number.isNaN(Date.parse(item.publishedAt))
        ? new Date(item.publishedAt).toISOString() : null,
      summary: typeof item.summary === "string" ? item.summary.trim().slice(0, 280) : null,
      imageUrl: typeof item.imageUrl === "string" && /^https:\/\//.test(item.imageUrl)
        ? item.imageUrl : null
    }))
    .sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || ""));
  return {
    generatedAt: data?.generatedAt && !Number.isNaN(Date.parse(data.generatedAt))
      ? new Date(data.generatedAt).toISOString() : null,
    items: clean,
    sourceErrors: Array.isArray(data?.sourceErrors)
      ? data.sourceErrors.filter(name => typeof name === "string") : []
  };
}

export async function loadNews(fetchImpl = fetch) {
  const response = await fetchWithTimeout(new URL("./news.json", document.baseURI), {
    headers: { Accept: "application/json" },
    cache: "no-cache"
  }, 12_000, fetchImpl);
  if (!response.ok) throw new Error(`HTTP ${response.status} al leer las noticias.`);
  return parseNews(await response.json());
}
