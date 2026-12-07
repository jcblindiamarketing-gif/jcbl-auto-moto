type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

type ServerCache = Map<string, CacheEntry<unknown>>;

const MAX_ENTRIES = 500;

const globalForServerCache = globalThis as typeof globalThis & {
  __jcblServerCache__?: ServerCache;
};

function getCache(): ServerCache {
  if (!globalForServerCache.__jcblServerCache__) {
    globalForServerCache.__jcblServerCache__ = new Map();
  }

  return globalForServerCache.__jcblServerCache__;
}

export function cacheGetFresh<T>(key: string): T | undefined {
  const entry = getCache().get(key);

  if (!entry || entry.expiresAt <= Date.now()) {
    return undefined;
  }

  return entry.value as T;
}

export function cacheGetStale<T>(key: string): T | undefined {
  const entry = getCache().get(key);

  return entry ? (entry.value as T) : undefined;
}

export function cacheSet<T>(
  key: string,
  value: T,
  ttlMs: number
): void {
  const cache = getCache();

  // Refreshing an existing key also makes it the newest entry.
  cache.delete(key);

  if (cache.size >= MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;

    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }

  cache.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}
