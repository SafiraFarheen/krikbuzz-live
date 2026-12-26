import { CHAT_RATE_LIMIT } from "@krikbuzz/shared";

export interface RateLimitResult {
  allowed: boolean;
  retryAfterMs: number;
  remaining: number;
}

/**
 * Sliding-window in-memory rate limiter (default: 5 messages per 10 seconds per user+match).
 *
 * Scaling note for walkthrough:
 * In a multi-instance cluster, swap the internal Map for a Redis sorted set (ZREMRANGEBYSCORE
 * + ZCARD + ZADD inside an atomic Lua script) so limits stay global across instances.
 */
export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();

  constructor(
    private readonly maxEvents: number = CHAT_RATE_LIMIT.MAX_MESSAGES,
    private readonly windowMs: number = CHAT_RATE_LIMIT.WINDOW_MS
  ) {}

  check(key: string, now = Date.now()): RateLimitResult {
    const cutoff = now - this.windowMs;
    const recent = (this.buckets.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= this.maxEvents) {
      const oldest = recent[0];
      const retryAfterMs = Math.max(200, oldest + this.windowMs - now);
      this.buckets.set(key, recent);
      return { allowed: false, retryAfterMs, remaining: 0 };
    }

    recent.push(now);
    this.buckets.set(key, recent);
    return {
      allowed: true,
      retryAfterMs: 0,
      remaining: Math.max(0, this.maxEvents - recent.length),
    };
  }

  prune(now = Date.now()): void {
    const cutoff = now - this.windowMs;
    for (const [key, timestamps] of this.buckets.entries()) {
      const active = timestamps.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, active);
      }
    }
  }

  reset(): void {
    this.buckets.clear();
  }
}

export const chatRateLimiter = new SlidingWindowRateLimiter();
