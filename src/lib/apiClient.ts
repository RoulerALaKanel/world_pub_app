import { cache, CacheTTL } from './cache';
import { queued } from './rateLimiter';
import { logger } from './logger';

// ─── Retry with exponential back-off ────────────────────────────────────────

interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  shouldRetry?: (err: unknown) => boolean;
}

const isTransient = (err: unknown): boolean => {
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return (
      msg.includes('network') ||
      msg.includes('timeout') ||
      msg.includes('fetch') ||
      msg.includes('503') ||
      msg.includes('429')
    );
  }
  return false;
};

export async function withRetry<T>(
  fn: () => PromiseLike<T>,
  opts: RetryOptions = {},
): Promise<T> {
  const { maxAttempts = 3, baseDelayMs = 500, shouldRetry = isTransient } = opts;

  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt === maxAttempts || !shouldRetry(err)) throw err;
      const delay = baseDelayMs * 2 ** (attempt - 1) + Math.random() * 200;
      await new Promise((r) => setTimeout(r, delay));
      logger.warn('api_retry', { attempt, error: String(err) });
    }
  }
  throw lastErr;
}

// ─── Cached + queued query ───────────────────────────────────────────────────

interface QueryOptions<T> {
  cacheKey?: string;
  cacheTTL?: number;
  retryOpts?: RetryOptions;
  transform?: (raw: unknown) => T;
}

export async function cachedQuery<T>(
  fn: () => PromiseLike<T>,
  opts: QueryOptions<T> = {},
): Promise<T> {
  const { cacheKey, cacheTTL = CacheTTL.MEDIUM, retryOpts, transform } = opts;

  if (cacheKey) {
    const hit = cache.get<T>(cacheKey);
    if (hit !== null) return hit;
  }

  const result = await queued(() => withRetry(fn, retryOpts));
  const final = transform ? transform(result) : result;

  if (cacheKey) cache.set(cacheKey, final, cacheTTL);
  return final;
}

// ─── Pagination helper ───────────────────────────────────────────────────────

export interface Page<T> {
  data: T[];
  hasMore: boolean;
  nextPage: number;
}

export function paginatedQuery<T>(
  fetcher: (from: number, to: number) => Promise<T[]>,
  pageSize = 20,
) {
  return async (page: number): Promise<Page<T>> => {
    const from = page * pageSize;
    const to = from + pageSize; // fetch one extra to detect hasMore
    const rows = await withRetry(() => fetcher(from, to));
    const hasMore = rows.length > pageSize;
    return {
      data: hasMore ? rows.slice(0, pageSize) : rows,
      hasMore,
      nextPage: page + 1,
    };
  };
}

// ─── Debounce ────────────────────────────────────────────────────────────────

export function debounce<T extends (...args: Parameters<T>) => void>(
  fn: T,
  delayMs: number,
): (...args: Parameters<T>) => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return (...args: Parameters<T>) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delayMs);
  };
}

// ─── Throttle ────────────────────────────────────────────────────────────────

export function throttle<T extends (...args: Parameters<T>) => void>(
  fn: T,
  intervalMs: number,
): (...args: Parameters<T>) => void {
  let lastCall = 0;
  return (...args: Parameters<T>) => {
    const now = Date.now();
    if (now - lastCall >= intervalMs) {
      lastCall = now;
      fn(...args);
    }
  };
}
