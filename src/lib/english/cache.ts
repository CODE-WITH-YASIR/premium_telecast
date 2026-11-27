import "server-only";
import { getOrSetCached, invalidateCacheKey } from "@/lib/cache/distributedCache";
import { englishStore } from "./store";
import type { EnglishChannel, EnglishSyncStats } from "./types";

export interface EnglishChannelSummary {
  id: string;
  name: string;
  normalized_name: string;
  logo_url: string | null;
  category: EnglishChannel["category"];
  language: string;
  country?: string | null;
  source_url: string;
  verified: boolean;
  featured?: boolean;
  health_status: EnglishChannel["health_status"];
  health_score: number;
  last_checked_at: number | null;
  resolution?: string | null;
  latency_ms?: number | null;
  streamCount: number;
}

export interface EnglishCatalogSnapshot {
  channels: EnglishChannel[];
  summaries: EnglishChannelSummary[];
  stats: EnglishSyncStats;
  cachedAt: number;
}

const ENGLISH_CACHE_KEY = "english:verified:catalog:v1";
const FRESH_TTL_MS = 5 * 60 * 1000;
const STALE_TTL_MS = 30 * 60 * 1000;

function toSummary(ch: EnglishChannel): EnglishChannelSummary {
  return {
    id: ch.id,
    name: ch.name,
    normalized_name: ch.normalized_name,
    logo_url: ch.logo_url,
    category: ch.category,
    language: ch.language,
    country: ch.country ?? null,
    source_url: ch.source_url,
    verified: ch.verified,
    featured: ch.featured,
    health_status: ch.health_status,
    health_score: ch.health_score,
    last_checked_at: ch.last_checked_at,
    resolution: ch.resolution ?? null,
    latency_ms: ch.latency_ms ?? null,
    streamCount: ch.streams?.length || 1,
  };
}

export async function getCachedEnglishChannels(options: {
  force?: boolean;
} = {}): Promise<EnglishCatalogSnapshot> {
  if (options.force) {
    englishStore.reloadFromDisk();
  }

  const { data } = await getOrSetCached<EnglishCatalogSnapshot>(
    ENGLISH_CACHE_KEY,
    async () => {
      const channels = englishStore.getAllChannels(true);
      const stats = englishStore.getSyncStats();
      return {
        channels,
        summaries: channels.map(toSummary),
        stats,
        cachedAt: Date.now(),
      };
    },
    {
      freshTtlMs: FRESH_TTL_MS,
      staleTtlMs: STALE_TTL_MS,
      force: options.force,
      useRedis: false, // Pre-verified static snapshot resides in process/bundle; L1 + Edge CDN caches serve sub-ms
    }
  );

  return data;
}

export function invalidateEnglishCache(): void {
  invalidateCacheKey(ENGLISH_CACHE_KEY);
  englishStore.reloadFromDisk();
}
