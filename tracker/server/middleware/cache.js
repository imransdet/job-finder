// Tiny in-memory TTL cache used to throttle Google Sheets reads (spec: cache 5 minutes).
const store = new Map(); // key -> { value, expires }

const DEFAULT_TTL_MS = 5 * 60 * 1000;

export function getCached(key) {
  const entry = store.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expires) {
    // Keep stale value available separately for fallback on upstream failure.
    return undefined;
  }
  return entry.value;
}

export function getStale(key) {
  const entry = store.get(key);
  return entry ? { value: entry.value, updatedAt: entry.updatedAt } : undefined;
}

export function setCached(key, value, ttl = DEFAULT_TTL_MS) {
  store.set(key, { value, expires: Date.now() + ttl, updatedAt: Date.now() });
}

export function invalidate(key) {
  store.delete(key);
}

// Wrap an async loader with caching + stale-on-error fallback.
// Returns { data, cached, stale, updatedAt }.
export async function cached(key, loader, ttl = DEFAULT_TTL_MS) {
  const fresh = getCached(key);
  if (fresh !== undefined) {
    const entry = store.get(key);
    return { data: fresh, cached: true, stale: false, updatedAt: entry?.updatedAt };
  }
  try {
    const value = await loader();
    setCached(key, value, ttl);
    return { data: value, cached: false, stale: false, updatedAt: Date.now() };
  } catch (err) {
    const stale = getStale(key);
    if (stale) {
      return { data: stale.value, cached: true, stale: true, updatedAt: stale.updatedAt, error: err };
    }
    throw err;
  }
}
