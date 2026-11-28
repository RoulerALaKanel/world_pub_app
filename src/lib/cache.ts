interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

class TTLCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private readonly defaultTTL: number;

  constructor(defaultTTLms = 30_000) {
    this.defaultTTL = defaultTTLms;
  }

  set<T>(key: string, data: T, ttlMs?: number): void {
    this.store.set(key, {
      data,
      expiresAt: Date.now() + (ttlMs ?? this.defaultTTL),
    });
  }

  get<T>(key: string): T | null {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.data;
  }

  invalidate(key: string): void {
    this.store.delete(key);
  }

  invalidatePrefix(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) this.store.delete(key);
    }
  }

  clear(): void {
    this.store.clear();
  }

  // Prune expired entries to prevent memory leaks
  prune(): void {
    const now = Date.now();
    for (const [key, entry] of this.store.entries()) {
      if (now > entry.expiresAt) this.store.delete(key);
    }
  }
}

// Singleton — shared across the whole app
export const cache = new TTLCache(30_000);

// Auto-prune every 5 minutes
setInterval(() => cache.prune(), 5 * 60 * 1_000);

export const CacheTTL = {
  SHORT: 15_000,    // 15s  — données temps réel (messages, notifs)
  MEDIUM: 60_000,   // 1min — données semi-fraîches (dashboard)
  LONG: 5 * 60_000, // 5min — données stables (marketplace, profils)
  HOUR: 60 * 60_000,
} as const;
