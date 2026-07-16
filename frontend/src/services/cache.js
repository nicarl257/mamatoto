// Simple in-memory cache for GET-like requests, keyed by string.
// Serves two purposes: (1) short TTL so re-mounting a page (tab switch,
// React StrictMode's double-invoked effects) reuses recent data instead
// of re-fetching, and (2) de-dupes concurrent calls for the same key so
// two callers firing at once share one in-flight request.
const store = new Map(); // key -> { data, expiresAt, inflight }

export function cachedGet(key, ttlMs, fetcher) {
  const entry = store.get(key);
  const now = Date.now();

  if (entry?.expiresAt > now) return Promise.resolve({ data: entry.data });
  if (entry?.inflight) return entry.inflight;

  const inflight = fetcher()
    .then((res) => {
      store.set(key, { data: res.data, expiresAt: Date.now() + ttlMs, inflight: null });
      return res;
    })
    .catch((err) => {
      store.delete(key);
      throw err;
    });

  store.set(key, { ...entry, inflight });
  return inflight;
}

export function invalidateCache(prefix) {
  for (const key of store.keys()) {
    if (key === prefix || key.startsWith(prefix)) store.delete(key);
  }
}

// Call on login/logout - this is an SPA, so switching accounts on a shared
// workstation doesn't reload the page, and a stale cache would otherwise
// leak the previous user's data for up to its TTL.
export function clearAllCache() {
  store.clear();
}
