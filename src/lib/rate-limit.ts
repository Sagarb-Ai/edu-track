/**
 * Minimal, dependency-free in-memory rate limiter for public server actions.
 *
 * Limitations: state is per-process. On serverless/multi-instance deployments a
 * shared store (e.g. Upstash Redis) should replace this. It is still useful as a
 * baseline guard against trivial scripted abuse and accidental double submits.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

export interface RateLimitOptions {
  windowMs: number;
  max: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterMs: number;
  remaining: number;
}

function prune(now: number) {
  if (buckets.size <= MAX_BUCKETS) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export function checkRateLimit(
  key: string,
  options: RateLimitOptions,
): RateLimitResult {
  const now = Date.now();
  prune(now);

  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + options.windowMs });
    return {
      allowed: true,
      retryAfterMs: 0,
      remaining: Math.max(0, options.max - 1),
    };
  }

  if (existing.count >= options.max) {
    return {
      allowed: false,
      retryAfterMs: existing.resetAt - now,
      remaining: 0,
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    retryAfterMs: 0,
    remaining: Math.max(0, options.max - existing.count),
  };
}

export function resetRateLimit(key: string) {
  buckets.delete(key);
}
