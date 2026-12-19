const responseCache = new Map();
const inFlight = new Map();

export const DEFAULT_TIMEOUT_MS = 12_000;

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
      responseCache.set(key, { value, expiresAt: Date.now() + ttlMs });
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
