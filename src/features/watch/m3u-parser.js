/**
 * Parser local y conservador de listas M3U.
 * Solo acepta URLs HTTPS; no descarga listas ni envía archivos a servidores.
 */
function safeLogoUrl(value) {
  try {
    const url = new URL(String(value || "").trim());
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

export const MAX_M3U_CHANNELS = 3000;

export function parseM3U(input) {
  const lines = String(input || "").replace(/^\uFEFF/, "").split(/\r?\n/);
  const channels = [];
  let pending = null;
  let rejected = 0;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#EXTINF:")) {
      const comma = line.indexOf(",");
      const metadata = comma >= 0 ? line.slice(0, comma) : line;
      const title = comma >= 0 ? line.slice(comma + 1).trim() : "";
      const attribute = name => {
        const match = metadata.match(new RegExp(name + '="([^"]*)"'));
        return match ? match[1] : "";
      };
      pending = {
        name: title || attribute("tvg-name") || "Canal sin nombre",
        logo: safeLogoUrl(attribute("tvg-logo")),
        group: attribute("group-title") || "Sin categoría"
      };
      continue;
    }
    if (line.startsWith("#")) continue;
    if (/^https:\/\//i.test(line)) {
      if (pending) channels.push({ ...pending, url: line });
    } else if (pending && /^[a-z][a-z0-9+.-]*:\/\//i.test(line)) {
      rejected += 1;
    }
    pending = null;
  }
  const seen = new Set();
  const unique = channels.filter(channel => {
    if (seen.has(channel.url)) return false;
    seen.add(channel.url);
    return true;
  });
  // Tope de seguridad: una lista gigante (o maliciosa) no debe colgar el
  // iPhone pintando decenas de miles de filas. Se declara el recorte.
  const truncated = Math.max(0, unique.length - MAX_M3U_CHANNELS);
  return { channels: unique.slice(0, MAX_M3U_CHANNELS), rejected, truncated };
}
