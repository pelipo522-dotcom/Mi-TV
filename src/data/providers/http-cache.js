const responseCache = new Map();
const inFlight = new Map();

export const DEFAULT_TIMEOUT_MS = 12_000;
export const MAX_CACHED_RESPONSES = 200;

/**
 * fetch con timeout para las consultas que no pasan por la caché JSON
 * (noticias del mismo origen, lista TDTChannels, tiempo, calendario de
 * temporada). Sin esto, una fuente lenta dejaba el botón en «cargando»
 * para siempre. AbortController en vez de AbortSignal.timeout por Safari.
 */
export async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("timeout")), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted && controller.signal.reason?.message === "timeout") {
      throw new Error(`La fuente tardó más de ${Math.round(timeoutMs / 1000)} s en responder.`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Small per-installation cache to avoid repeated identical requests.
 * This is not a shared quota-control layer; a hosted deployment will need
 * a compliant central cache before serving a large audience.
 *
 * Every request has a timeout so one slow provider cannot block the whole
 * agenda, and identical in-flight requests are shared.
 */
export async function fetchJsonCached(url, { signal, fetchImpl = fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}, ttlMs = 60_000) {
  const key = String(url);
  const cached = responseCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  if (inFlight.has(key)) return inFlight.get(key);

  const request = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error("timeout")), timeoutMs);
    const onAbort = () => controller.abort(signal?.reason);
    if (signal) {
      if (signal.aborted) controller.abort(signal.reason);
      else signal.addEventListener("abort", onAbort, { once: true });
    }
    try {
      const response = await fetchImpl(key, {
        signal: controller.signal,
        headers: { Accept: "application/json" }
      });
      if (!response.ok) throw new Error(`HTTP ${response.status} al consultar proveedor deportivo.`);
      const value = await response.json();
      // Poda: sin límite, una PWA abierta días acumularía respuestas
      // caducadas en memoria. Fuera las caducadas y, si aún sobran, las
      // más antiguas (Map conserva el orden de inserción).
      const now = Date.now();
      for (const [cachedKey, entry] of responseCache) {
        if (entry.expiresAt <= now) responseCache.delete(cachedKey);
      }
      responseCache.set(key, { value, expiresAt: now + ttlMs });
      while (responseCache.size > MAX_CACHED_RESPONSES) {
        responseCache.delete(responseCache.keys().next().value);
      }
      return value;
    } catch (error) {
      if (controller.signal.aborted && controller.signal.reason?.message === "timeout") {
        throw new Error(`La fuente tardó más de ${Math.round(timeoutMs / 1000)} s en responder.`);
      }
      throw error;
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", onAbort);
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, request);
  return request;
}

export function clearProviderCache() {
  responseCache.clear();
  inFlight.clear();
}
