import "server-only";
import { isRedisConfigured, redisPipeline } from "./cache/distributedCache";

/**
 * High-concurrency Fixed-Window Rate Limiter.
 *
 * - L1 per-process bounded Map (capped at MAX_BUCKETS = 15,000 so IP-randomized DDoS bursts
 *   cannot exhaust Node.js heap memory).
 * - L2 Upstash Redis REST pipeline (`INCR` + `PEXPIRE`) when Redis env vars are configured,
 *   providing strict shared rate limits across horizontally scaled containers / serverless PoPs.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const MAX_BUCKETS = 15_000;
const globalBuckets = globalThis as unknown as {
  __niyanRateBuckets?: Map<string, Bucket>;
  __niyanRateCleaner?: ReturnType<typeof setInterval>;
};

const buckets = (globalBuckets.__niyanRateBuckets ??= new Map<string, Bucket>());

if (!globalBuckets.__niyanRateCleaner) {
  globalBuckets.__niyanRateCleaner = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt < now) buckets.delete(key);
    }
  }, 60 * 1000);
  globalBuckets.__niyanRateCleaner.unref?.();
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  resetAtEpochSeconds: number;
}

function checkL1RateLimit(
  clientKey: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const bucket = buckets.get(clientKey);

  if (!bucket || bucket.resetAt < now) {
    if (buckets.size >= MAX_BUCKETS && !buckets.has(clientKey)) {
      // Evict oldest entry to guarantee bounded heap
      const oldest = buckets.keys().next().value;
      if (oldest) buckets.delete(oldest);
    }
    const resetAt = now + windowMs;
    buckets.delete(clientKey);
    buckets.set(clientKey, { count: 1, resetAt });
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: 0,
      resetAtEpochSeconds: Math.ceil(resetAt / 1000),
    };
  }

  if (bucket.count >= limit) {
    return {
      allowed: false,
      limit,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      resetAtEpochSeconds: Math.ceil(bucket.resetAt / 1000),
    };
  }

  bucket.count += 1;
  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - bucket.count),
    retryAfterSeconds: 0,
    resetAtEpochSeconds: Math.ceil(bucket.resetAt / 1000),
  };
}

/**
 * Synchronous in-process rate check (fastest path, zero network overhead).
 */
export function checkRateLimit(
  clientKey: string,
  { limit = 120, windowMs = 60_000 }: { limit?: number; windowMs?: number } = {}
): RateLimitResult {
  return checkL1RateLimit(clientKey, limit, windowMs);
}

/**
 * Async distributed rate check: enforces via shared Redis across instances when configured,
 * otherwise runs L1 bounded check cleanly with automatic failover.
 */
export async function checkDistributedRateLimit(
  clientKey: string,
  { limit = 120, windowMs = 60_000 }: { limit?: number; windowMs?: number } = {}
): Promise<RateLimitResult> {
  if (!isRedisConfigured()) {
    return checkL1RateLimit(clientKey, limit, windowMs);
  }

  const windowBucket = Math.floor(Date.now() / windowMs);
  const redisKey = `niyan:rl:${clientKey}:${windowBucket}`;
  const res = await redisPipeline<number>([
    ["INCR", redisKey],
    ["PEXPIRE", redisKey, windowMs, "NX"],
  ]);

  const count = res?.[0]?.result;
  if (typeof count === "number") {
    const resetAt = (windowBucket + 1) * windowMs;
    const allowed = count <= limit;
    return {
      allowed,
      limit,
      remaining: Math.max(0, limit - count),
      retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil((resetAt - Date.now()) / 1000)),
      resetAtEpochSeconds: Math.ceil(resetAt / 1000),
    };
  }

  return checkL1RateLimit(clientKey, limit, windowMs);
}

/** Builds RFC-friendly rate limit headers for API responses. */
export function buildRateLimitHeaders(rate: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(rate.limit),
    "X-RateLimit-Remaining": String(rate.remaining),
    "X-RateLimit-Reset": String(rate.resetAtEpochSeconds),
    ...(rate.retryAfterSeconds > 0 ? { "Retry-After": String(rate.retryAfterSeconds) } : {}),
  };
}

/** Best-effort client IP + route bucket extraction behind CDN / load balancers. */
export function getClientKey(request: Request, scope = "api"): string {
  const cfIp = request.headers.get("cf-connecting-ip");
  const realIp = request.headers.get("x-real-ip");
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ip =
    cfIp?.trim() ||
    realIp?.trim() ||
    forwardedFor?.split(",")[0]?.trim() ||
    "unknown";
  return `${scope}:${ip}`;
}

export function getRateLimiterStats() {
  return {
    activeBuckets: buckets.size,
    maxBuckets: MAX_BUCKETS,
  };
}
