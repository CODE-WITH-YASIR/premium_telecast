import "server-only";

/**
 * Multi-tier Distributed Runtime Cache (L1 bounded in-memory + L2 optional Upstash Redis REST).
 *
 * - Works out of the box with zero external dependencies (L1 in-memory with LRU cap).
 * - Automatically shares cache state and distributed job locks across serverless instances / pods
 *   whenever UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are set.
 * - Includes single-flight request coalescing + stale-while-revalidate + circuit-breaker failover
 *   so an external Redis outage gracefully falls back to L1 without failing user requests.
 */

interface CacheEntry<T> {
  value: T;
  createdAt: number;
  freshUntil: number;
  staleUntil: number;
}

const MAX_L1_ENTRIES = 250;
const globalCacheStore = globalThis as unknown as {
  __niyanL1Cache?: Map<string, CacheEntry<unknown>>;
  __niyanL1InFlight?: Map<string, Promise<unknown>>;
  __niyanLocalLocks?: Map<string, number>;
  __niyanRedisCircuitUntil?: number;
};

const l1Cache = (globalCacheStore.__niyanL1Cache ??= new Map<string, CacheEntry<unknown>>());
const inFlightMap = (globalCacheStore.__niyanL1InFlight ??= new Map<string, Promise<unknown>>());
const localLocks = (globalCacheStore.__niyanLocalLocks ??= new Map<string, number>());

export function isRedisConfigured(): boolean {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

function isRedisCircuitOpen(): boolean {
  return Boolean(
    globalCacheStore.__niyanRedisCircuitUntil &&
      Date.now() < globalCacheStore.__niyanRedisCircuitUntil
  );
}

export async function redisRestCommand<T = unknown>(command: Array<string | number>): Promise<T | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token || isRedisCircuitOpen()) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1200);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      if (res.status >= 500) {
        globalCacheStore.__niyanRedisCircuitUntil = Date.now() + 15_000;
      }
      return null;
    }
    const payload = (await res.json()) as { result?: T; error?: string };
    if (payload.error) return null;
    return payload.result ?? null;
  } catch {
    // Open circuit briefly on timeout/network failure so API latency stays low
    globalCacheStore.__niyanRedisCircuitUntil = Date.now() + 15_000;
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function redisPipeline<T = unknown>(
  commands: Array<Array<string | number>>
): Promise<Array<{ result?: T; error?: string }> | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token || isRedisCircuitOpen()) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1200);
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      if (res.status >= 500) {
        globalCacheStore.__niyanRedisCircuitUntil = Date.now() + 15_000;
      }
      return null;
    }
    return (await res.json()) as Array<{ result?: T; error?: string }>;
  } catch {
    globalCacheStore.__niyanRedisCircuitUntil = Date.now() + 15_000;
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function setL1<T>(key: string, value: T, freshTtlMs: number, staleTtlMs: number): void {
  if (l1Cache.size >= MAX_L1_ENTRIES && !l1Cache.has(key)) {
    const oldestKey = l1Cache.keys().next().value;
    if (oldestKey) l1Cache.delete(oldestKey);
  }
  const now = Date.now();
  // Delete & re-insert to keep LRU insertion order
  l1Cache.delete(key);
  l1Cache.set(key, {
    value,
    createdAt: now,
    freshUntil: now + freshTtlMs,
    staleUntil: now + freshTtlMs + staleTtlMs,
  });
}

export async function getOrSetCached<T>(
  key: string,
  loader: () => Promise<T>,
  options: {
    freshTtlMs: number;
    staleTtlMs?: number;
    force?: boolean;
    useRedis?: boolean;
  }
): Promise<{ data: T; source: "l1" | "l1-stale" | "l2-redis" | "origin" }> {
  const staleTtlMs = options.staleTtlMs ?? options.freshTtlMs * 3;
  const now = Date.now();

  if (!options.force) {
    const hit = l1Cache.get(key) as CacheEntry<T> | undefined;
    if (hit) {
      if (now < hit.freshUntil) {
        return { data: hit.value, source: "l1" };
      }
      if (now < hit.staleUntil) {
        // Stale-while-revalidate: serve stale immediately, refresh single-flight in background
        if (!inFlightMap.has(key)) {
          const refreshPromise = loader()
            .then((fresh) => {
              setL1(key, fresh, options.freshTtlMs, staleTtlMs);
              if (options.useRedis && isRedisConfigured()) {
                const totalSec = Math.max(10, Math.floor((options.freshTtlMs + staleTtlMs) / 1000));
                void redisRestCommand(["SET", `niyan:cache:${key}`, JSON.stringify(fresh), "EX", totalSec]);
              }
              return fresh;
            })
            .catch(() => hit.value)
            .finally(() => {
              inFlightMap.delete(key);
            });
          inFlightMap.set(key, refreshPromise);
        }
        return { data: hit.value, source: "l1-stale" };
      }
    }

    if (options.useRedis && isRedisConfigured()) {
      const raw = await redisRestCommand<string>(["GET", `niyan:cache:${key}`]);
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as T;
          setL1(key, parsed, options.freshTtlMs, staleTtlMs);
          return { data: parsed, source: "l2-redis" };
        } catch {
          // Ignore malformed Redis payload
        }
      }
    }
  }

  const existingFlight = inFlightMap.get(key) as Promise<T> | undefined;
  if (existingFlight) {
    const data = await existingFlight;
    return { data, source: "l1" };
  }

  const flight = loader()
    .then((fresh) => {
      setL1(key, fresh, options.freshTtlMs, staleTtlMs);
      if (options.useRedis && isRedisConfigured()) {
        const totalSec = Math.max(10, Math.floor((options.freshTtlMs + staleTtlMs) / 1000));
        void redisRestCommand(["SET", `niyan:cache:${key}`, JSON.stringify(fresh), "EX", totalSec]);
      }
      return fresh;
    })
    .finally(() => {
      inFlightMap.delete(key);
    });

  inFlightMap.set(key, flight);
  const data = await flight;
  return { data, source: "origin" };
}

export function invalidateCacheKey(key: string): void {
  l1Cache.delete(key);
  if (isRedisConfigured()) {
    void redisRestCommand(["DEL", `niyan:cache:${key}`]);
  }
}

/**
 * Distributed lock for preventing duplicate cron/sync background jobs across instances.
 */
export async function acquireDistributedLock(jobName: string, ttlMs = 120_000): Promise<boolean> {
  const now = Date.now();
  const localUntil = localLocks.get(jobName) ?? 0;
  if (localUntil > now) return false;

  if (isRedisConfigured()) {
    const token = `${process.pid}_${now}`;
    const res = await redisRestCommand<string>(["SET", `niyan:lock:${jobName}`, token, "PX", ttlMs, "NX"]);
    if (res !== "OK") {
      // If Redis explicitly rejected (lock held by another node), return false
      if (res === null && !isRedisCircuitOpen()) return false;
    }
  }

  localLocks.set(jobName, now + ttlMs);
  return true;
}

export async function releaseDistributedLock(jobName: string): Promise<void> {
  localLocks.delete(jobName);
  if (isRedisConfigured()) {
    await redisRestCommand(["DEL", `niyan:lock:${jobName}`]);
  }
}

export function getCacheStats() {
  return {
    l1Entries: l1Cache.size,
    maxL1Entries: MAX_L1_ENTRIES,
    inFlightRefreshes: inFlightMap.size,
    redisConfigured: isRedisConfigured(),
    redisCircuitOpen: isRedisCircuitOpen(),
  };
}
