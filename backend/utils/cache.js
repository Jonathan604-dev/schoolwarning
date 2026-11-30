const cacheStore = new Map();

/**
 * Get item from in-memory cache
 */
export const getCache = (key) => {
  const item = cacheStore.get(key);
  if (!item) return null;

  // Evict if expired
  if (Date.now() > item.expiry) {
    cacheStore.delete(key);
    return null;
  }

  return item.value;
};

/**
 * Set item in cache with standard TTL (default: 5 minutes)
 */
export const setCache = (key, value, ttlMs = 300000) => {
  cacheStore.set(key, {
    value,
    expiry: Date.now() + ttlMs,
  });
};

/**
 * Invalidate specific keys matching a partial pattern
 */
export const invalidateCache = (pattern) => {
  let invalidatedCount = 0;
  for (const key of cacheStore.keys()) {
    if (key.includes(pattern)) {
      cacheStore.delete(key);
      invalidatedCount++;
    }
  }
  if (invalidatedCount > 0) {
    console.log(`[CACHE] Invalidated ${invalidatedCount} key(s) matching pattern: "${pattern}"`);
  }
};

/**
 * Wipe entire cache
 */
export const clearCache = () => {
  cacheStore.clear();
  console.log("[CACHE] In-memory cache cleared successfully.");
};
