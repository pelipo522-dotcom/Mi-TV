const responseCache = new Map();

/**
 * Small per-installation cache to avoid repeated identical requests.
 * This is not a shared quota-control layer; a hosted deployment will need
 * a compliant central cache before serving a large audience.
 */
export async function fetchJsonCached(url, { signal, fetchImpl = fetch } = {}, ttlMs = 60_000) {
  const key = String(url);
  const cached = responseCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const response = await fetchImpl(key, {
    signal,
    headers: { Accept: "application/json" }
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} al consultar proveedor deportivo.`);
  const value = await response.json();
  responseCache.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

export function clearProviderCache() {
  responseCache.clear();
}
