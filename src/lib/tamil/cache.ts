import "server-only";
import { getOrSetCached, invalidateCacheKey } from "@/lib/cache/distributedCache";
import { TAMIL_CONFIG } from "./config";
import { TamilHealthEngine } from "./engine";
import { tamilStore } from "./store";
import type { TamilChannel, TamilSyncStats } from "./types";

export interface TamilChannelSummary {
  id: string;
  name: string;
  normalized_name: string;
  logo_url: string | null;
  category: TamilChannel["category"];
  language: string;
  group_title: string | null;
  source_url: string;
  verified: boolean;
  health_status: TamilChannel["health_status"];
  health_score: number;
  last_checked_at: number | null;
  resolution?: string | null;
  latency_ms?: number | null;
  streamCount: number;
}

export interface TamilCatalogSnapshot {
  channels: TamilChannel[];
  summaries: TamilChannelSummary[];
  stats: TamilSyncStats;
  cachedAt: number;
}

const TAMIL_CACHE_KEY = "tamil:verified:catalog:v1";

function toSummary(ch: TamilChannel): TamilChannelSummary {
  return {
    id: ch.id,
    name: ch.name,
    normalized_name: ch.normalized_name,
    logo_url: ch.logo_url,
    category: ch.category,
    language: ch.language,
    group_title: ch.group_title ?? null,
    source_url: ch.source_url,
    verified: ch.verified,
    health_status: ch.health_status,
    health_score: ch.health_score,
    last_checked_at: ch.last_checked_at,
    resolution: ch.resolution ?? null,
    latency_ms: ch.latency_ms ?? null,
    streamCount: ch.streams?.length || 1,
  };
}

export async function getCachedTamilChannels(options: {
  force?: boolean;
} = {}): Promise<TamilCatalogSnapshot> {
  if (options.force) {
    tamilStore.reloadFromDisk();
  }

  const { data } = await getOrSetCached<TamilCatalogSnapshot>(
    TAMIL_CACHE_KEY,
    async () => {
      const stats = tamilStore.getSyncStats();
      if (stats.unique_channels === 0) {
        await TamilHealthEngine.syncPlaylist();
      }
      const verifiedChannels = tamilStore.getAllChannels(true);
      const updatedStats = tamilStore.getSyncStats();
      return {
        channels: verifiedChannels,
        summaries: verifiedChannels.map(toSummary),
        stats: updatedStats,
        cachedAt: Date.now(),
      };
    },
    {
      freshTtlMs: TAMIL_CONFIG.PUBLIC_CACHE_TTL_MS,
      staleTtlMs: TAMIL_CONFIG.PUBLIC_CACHE_TTL_MS * 3,
      force: options.force,
      useRedis: false,
    }
  );

  return data;
}

export function invalidateTamilCache(): void {
  invalidateCacheKey(TAMIL_CACHE_KEY);
  tamilStore.reloadFromDisk();
}
