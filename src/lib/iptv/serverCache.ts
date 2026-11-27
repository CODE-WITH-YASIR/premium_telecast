import "server-only";
import { getCacheStats as getDistributedStats, getOrSetCached } from "@/lib/cache/distributedCache";
import { fetchAllChannels } from "./service";
import { CACHE_TTL_MS } from "./config";
import type { FetchChannelsResult } from "./types";

/**
 * Server-side playlist cache with Stale-While-Revalidate + Single-Flight Coalescing.
 *
 * - Eliminates cold-cache request herd: even at 10,000 concurrent users, at most
 *   ONE origin fetch executes per fresh window per instance (or shared via Redis if enabled).
 * - Preserves prior valid channels whenever upstream IPTV sources experience transient outages.
 */

const GLOBAL_CACHE_KEY = "iptv:global:playlist:v2";
const STALE_WINDOW_MS = 60 * 60 * 1000; // Serve stale up to 1 hour if upstream fails

let lastKnownGood: FetchChannelsResult | null = null;
let lastKnownGoodAt = 0;

async function fetchFresh(): Promise<FetchChannelsResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const result = await fetchAllChannels(controller.signal);

    if (result.totalFailure && lastKnownGood) {
      return lastKnownGood;
    }

    if (!result.totalFailure) {
      lastKnownGood = result;
      lastKnownGoodAt = Date.now();
    }

    return result;
  } finally {
    clearTimeout(timeout);
  }
}

export async function getCachedChannels(
  options: { force?: boolean } = {}
): Promise<FetchChannelsResult> {
  const { data } = await getOrSetCached<FetchChannelsResult>(
    GLOBAL_CACHE_KEY,
    fetchFresh,
    {
      freshTtlMs: CACHE_TTL_MS,
      staleTtlMs: STALE_WINDOW_MS,
      force: options.force,
      useRedis: false,
    }
  );
  return data;
}

export function getCacheStatus() {
  return {
    hasData: lastKnownGood !== null,
    channelCount: lastKnownGood?.channels.length ?? 0,
    lastFetchedAt: lastKnownGood?.fetchedAt ?? null,
    ageMs: lastKnownGood ? Date.now() - lastKnownGoodAt : null,
    distributedCache: getDistributedStats(),
  };
}
