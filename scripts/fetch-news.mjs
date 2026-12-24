#!/usr/bin/env node
// Mi TV · Robot de noticias deportivas
// Descarga los RSS públicos de la prensa deportiva en GitHub Actions (sin
// CORS) y escribe public/news.json, que la PWA lee del mismo origen.
// Sin dependencias. Solo titulares con atribución y enlace al medio; nunca
// se inventan titulares. Si una fuente falla se registra en sourceErrors y
// se sigue con las demás; si ninguna devuelve titulares, no se sobrescribe
// el news.json anterior y la ejecución falla para que se note.
import { writeFile, rename } from "node:fs/promises";
import { pathToFileURL, fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const OUT_PATH = join(REPO_ROOT, "public", "news.json");
const USER_AGENT = "Mozilla/5.0 (compatible; MiTVNewsRobot/1.0; GitHub Actions) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

// URLs verificadas en vivo el 2026-12-19 a través del robot de Mi Todo
// (7/7 feeds deportivos OK desde GitHub Actions). Diario Sur y Málaga Hoy
// en Mi Todo son feeds generalistas: aquí se prueba primero su sección
// deportiva y, si no existe, se cae al generalista filtrando por ruta.
// El JSON declara qué URL se usó en cada fuente (usedUrl/status).
// `section` solo donde el feed es de un único deporte (las secciones de
// AS): la PWA la usa para las pestañas por deporte sin adivinar. Los feeds
// de portada mezclan deportes y van sin sección (null en cada titular);
// la PWA clasifica esos por palabras clave y declara la heurística.
export const FEEDS = [
  { name: "MARCA", cap: 20, urls: ["https://www.marca.com/rss/googlenews/portada.xml"] },
  { name: "AS · Fútbol", section: "futbol", cap: 20, urls: ["https://feeds.as.com/mrss-s/pages/as/site/as.com/section/futbol/portada/"] },
  { name: "AS · Motor", section: "motor", cap: 10, urls: ["https://feeds.as.com/mrss-s/pages/as/site/as.com/section/motor/portada/"] },
  { name: "AS · Baloncesto", section: "baloncesto", cap: 10, urls: ["https://feeds.as.com/mrss-s/pages/as/site/as.com/section/baloncesto/portada/"] },
  { name: "AS · Tenis", section: "tenis", cap: 10, urls: ["https://feeds.as.com/mrss-s/pages/as/site/as.com/section/tenis/portada/"] },
  { name: "Mundo Deportivo", cap: 20, urls: ["https://www.mundodeportivo.com/feed/rss/home/"] },
  { name: "Diario Sur", cap: 15, filterPath: /\/(deportes|malagacf)\//, urls: [
    "https://www.diariosur.es/rss/2.0/?section=malagacf",
    "https://www.diariosur.es/rss/2.0/?section=deportes",
    "https://www.diariosur.es/rss/2.0/?section=ultima-hora"
  ] },
  { name: "Málaga Hoy", cap: 15, filterPath: /\/deportes\//, urls: [
    "https://www.malagahoy.es/rss/deportes/",
    "https://www.malagahoy.es/rss/malaga/"
  ] }
].map(feed => ({ ...feed, url: feed.urls[0] }));

export function decodeEntities(value) {
  return String(value || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&#0?39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch (e) { return ""; } })
    .replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(parseInt(d, 10)); } catch (e) { return ""; } })
    .replace(/&amp;/g, "&");
}

export function stripHtml(value) {
  // Primero se desenvuelve el CDATA: si se quitan las etiquetas antes, el
  // patrón <[^>]*> se come el contenido hasta el primer ">" del "]]>" y el
  // titular se pierde (casi todos los RSS envuelven los títulos en CDATA).
  return decodeEntities(String(value || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function tagText(block, names) {
  for (const name of names) {
    const m = block.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + "\\s*>", "i"));
    if (m) return stripHtml(m[1]);
  }
  return "";
}

function tagAttr(block, tag, attr) {
  const m = block.match(new RegExp("<" + tag + "[^>]*\\b" + attr + "\\s*=\\s*\"([^\"]+)\"", "i"));
  return m ? m[1].trim() : "";
}

function itemImage(block, descriptionHtml) {
  for (const tag of ["media:thumbnail", "media:content"]) {
    const url = tagAttr(block, tag, "url");
    const type = tagAttr(block, tag, "type");
    if (/^https?:\/\//i.test(url) && !/^video\//i.test(type) && !/dailymotion|youtube|vimeo/i.test(url)) return url;
  }
  const enc = block.match(/<enclosure[^>]*>/i);
  if (enc) {
    const url = tagAttr(enc[0], "enclosure", "url");
    const type = tagAttr(enc[0], "enclosure", "type");
    if (/^https?:\/\//i.test(url) && (/^image\//i.test(type) || /\.(?:jpe?g|png|webp|gif)(?:[?#]|$)/i.test(url))) return url;
  }
  const img = String(descriptionHtml || "").match(/<img[^>]+(?:src|data-src)\s*=\s*"([^"]+)"/i);
  if (img && /^https?:\/\//i.test(img[1])) return img[1];
  return "";
}

// Parsea un RSS/Atom y devuelve [{title, url, date, source, image, description}].
export function parseRssFeed(xmlText) {
  const xml = String(xmlText || "");
  if (/<parsererror/i.test(xml)) throw new Error("El RSS no tiene un formato válido.");
  const blocks = [
    ...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item\s*>/gi),
    ...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry\s*>/gi)
  ].map(m => m[1]);
  const items = [];
  for (const block of blocks) {
    const title = tagText(block, ["title"]);
    let url = tagAttr(block, "link", "href") || tagText(block, ["link"]);
    if (!url) {
      const guid = tagText(block, ["guid"]);
      if (/^https?:\/\//i.test(guid)) url = guid;
    }
    if (!title || !/^https?:\/\//i.test(url || "")) continue;
    const descriptionRaw = block.match(/<(?:description|summary|content:encoded|content)(?:\s[^>]*)?>([\s\S]*?)<\/(?:description|summary|content:encoded|content)\s*>/i)?.[1] || "";
    const description = stripHtml(descriptionRaw).slice(0, 260);
    items.push({
      title,
      url: url.trim(),
      date: tagText(block, ["pubDate", "published", "updated", "dc:date"]),
      source: tagText(block, ["dc:creator", "creator", "author", "source"]),
      image: itemImage(block, descriptionRaw),
      description
    });
  }
  return items;
}


export function buildNews(feedResults, nowMs = Date.now()) {
  const items = [];
  const sourceErrors = [];
  const sources = [];
  for (const entry of feedResults || []) {
    if (entry.status !== "fulfilled") {
      sourceErrors.push(entry.feed.name);
      sources.push({ name: entry.feed.name, status: "error", items: 0, usedUrl: null });
      continue;
    }
    const cap = entry.feed.cap || 20;
    const kept = (entry.value || [])
      .map(item => {
        const published = Date.parse(item.date || "");
        return {
          title: item.title,
          url: item.url,
          source: entry.feed.name,
          section: entry.feed.section || null,
          publishedAt: Number.isFinite(published) ? new Date(published).toISOString() : null,
          summary: item.description ? item.description.slice(0, 200) : null,
          // Solo HTTPS: un http:// lo bloquearía la CSP de la PWA y
          // quedaría como imagen rota; mejor sin imagen que rota.
          imageUrl: /^https:\/\//.test(item.image || "") ? item.image : null
        };
      })
      .filter(item => item.title && /^https:\/\//.test(item.url)
        && item.publishedAt
        && Date.parse(item.publishedAt) <= nowMs + 2 * 3600_000
        && Date.parse(item.publishedAt) >= nowMs - 48 * 3600_000)
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .slice(0, cap);
    items.push(...kept);
    sources.push({
      name: entry.feed.name,
      status: entry.usedUrl && entry.feed.urls && entry.usedUrl !== entry.feed.urls[0] ? "fallback" : "ok",
      items: kept.length,
      usedUrl: entry.usedUrl || entry.feed.url || null
    });
  }
  const unique = [...new Map(
    items
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .map(item => [item.url.replace(/[?#].*$/, ""), item])
  ).values()].slice(0, 80);
  return {
    generatedAt: new Date(nowMs).toISOString(),
    items: unique,
    sources,
    sourceErrors
  };
}

// Publicación parcial solo si quedan al menos 3 fuentes y 10 titulares;
// si no, el robot falla (código 1) y la versión anterior sigue en Pages.
// Los fallos no se esconden: GitHub avisa del workflow en rojo.
export function publishDecision(doc) {
  // Una fuente que responde pero no aporta ningún titular utilizable no
  // cuenta como fuente válida: si contara, el robot publicaría en verde
  // con menos de 3 fuentes reales y el fallo quedaría escondido.
  const okSources = (doc?.sources || []).filter(source => source.status !== "error" && source.items > 0).length;
  const items = doc?.items?.length || 0;
  return { publish: okSources >= 3 && items >= 10, okSources, items };
}

async function fetchText(url, timeoutMs = 15000) {
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8", "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.text();
    } catch (error) {
      lastError = error;
      if (attempt === 0) await new Promise(r => setTimeout(r, 1200));
    }
  }
  throw lastError || new Error("Sin respuesta");
}

async function fetchFeed(feed) {
  let lastError = null;
  for (const url of feed.urls || [feed.url]) {
    try {
      const xml = await fetchText(url);
      let items = parseRssFeed(xml);
      const isFallback = url !== (feed.urls || [feed.url])[0];
      if (isFallback && feed.filterPath) {
        items = items.filter(item => feed.filterPath.test(item.url));
      }
      if (!items.length) throw new Error("RSS sin titulares utilizables");
      return { items, usedUrl: url };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("Sin respuesta");
}

async function main() {
  const settled = await Promise.allSettled(FEEDS.map(feed => fetchFeed(feed)));
  const doc = buildNews(FEEDS.map((feed, i) => settled[i].status === "fulfilled"
    ? { feed, status: "fulfilled", value: settled[i].value.items, usedUrl: settled[i].value.usedUrl }
    : { feed, status: "rejected", reason: settled[i].reason }));
  for (const source of doc.sources) {
    console.log(`${source.name}: ${source.status === "error" ? "SIN RESPUESTA" : source.items + " titulares (" + source.status + ", " + source.usedUrl + ")"}`);
  }
  const decision = publishDecision(doc);
  if (!decision.publish) {
    console.error(`No se publica: ${decision.okSources} fuentes OK y ${decision.items} titulares (mínimo 3 y 10). La versión anterior sigue en Pages.`);
    process.exit(1);
  }
  const tmp = OUT_PATH + ".tmp";
  await writeFile(tmp, JSON.stringify(doc, null, 2) + "\n", "utf8");
  await rename(tmp, OUT_PATH);
  console.log(`news.json publicado: ${doc.items.length} titulares, fuentes caídas: ${doc.sourceErrors.join(", ") || "ninguna"}.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error("Robot de noticias falló:", error);
    process.exit(1);
  });
}
