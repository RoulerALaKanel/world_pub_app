// Token bucket rate limiter — prevents hammering Supabase under load
class TokenBucket {
  private tokens: number;
  private lastRefill: number;

  constructor(
    private readonly capacity: number,
    private readonly refillRatePerMs: number,
  ) {
    this.tokens = capacity;
    this.lastRefill = Date.now();
  }

  private refill(): void {
    const now = Date.now();
    const elapsed = now - this.lastRefill;
    const newTokens = elapsed * this.refillRatePerMs;
    this.tokens = Math.min(this.capacity, this.tokens + newTokens);
    this.lastRefill = now;
  }

  consume(tokens = 1): boolean {
    this.refill();
    if (this.tokens >= tokens) {
      this.tokens -= tokens;
      return true;
    }
    return false;
  }

  get available(): number {
    this.refill();
    return Math.floor(this.tokens);
  }
}

type QueuedTask<T> = {
  fn: () => PromiseLike<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
};

// Serialised request queue — drains one at a time, respects rate limit
class RequestQueue {
   
  private queue: QueuedTask<any>[] = [];
  private running = false;
  private readonly bucket: TokenBucket;

  // Default: 30 req/s, burst up to 60
  constructor(rps = 30, burst = 60) {
    this.bucket = new TokenBucket(burst, rps / 1_000);
  }

  enqueue<T>(fn: () => PromiseLike<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push({ fn, resolve, reject });
      this.drain();
    });
  }

  private async drain(): Promise<void> {
    if (this.running) return;
    this.running = true;

    while (this.queue.length > 0) {
      if (!this.bucket.consume()) {
        // Wait until the bucket has at least 1 token (~33ms at 30 rps)
        await sleep(50);
        continue;
      }
      const task = this.queue.shift()!;
      try {
        task.resolve(await task.fn());
      } catch (err) {
        task.reject(err);
      }
    }

    this.running = false;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// Singleton queues — one per concern
export const apiQueue = new RequestQueue(30, 60);
export const realtimeQueue = new RequestQueue(10, 20);

// Convenience: wrap any async fn with the shared queue
export function queued<T>(fn: () => PromiseLike<T>): Promise<T> {
  return apiQueue.enqueue(fn);
}
