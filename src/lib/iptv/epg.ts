import "server-only";
import { getOrSetCached } from "@/lib/cache/distributedCache";
import { IPTV_ORG_GUIDES_URL } from "./config";

export interface EpgGuideEntry {
  channel: string;
  site: string;
  site_name: string;
  lang: string;
}

const EPG_CACHE_KEY = "iptv:epg:guides:v1";
const GUIDE_FRESH_TTL_MS = 60 * 60 * 1000; // 1 hour fresh
const GUIDE_STALE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours stale fallback

let lastKnownGuides: Map<string, EpgGuideEntry> = new Map();

export async function getEpgGuidesMap(): Promise<Map<string, EpgGuideEntry>> {
  const { data } = await getOrSetCached<Map<string, EpgGuideEntry>>(
    EPG_CACHE_KEY,
    async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12_000);
      try {
        const res = await fetch(IPTV_ORG_GUIDES_URL, {
          signal: controller.signal,
          cache: "no-store",
        });

        if (!res.ok) {
          return lastKnownGuides;
        }

        const entries = (await res.json()) as Array<{
          channel?: string;
          site?: string;
          site_name?: string;
          lang?: string;
        }>;

        const map = new Map<string, EpgGuideEntry>();
        for (const item of entries) {
          if (!item.channel || !item.site) continue;
          const base = item.channel.toLowerCase();
          if (!map.has(base)) {
            map.set(base, {
              channel: item.channel,
              site: item.site,
              site_name: item.site_name || item.channel,
              lang: item.lang || "en",
            });
          }
        }

        if (map.size > 0) {
          lastKnownGuides = map;
        }
        return map.size > 0 ? map : lastKnownGuides;
      } catch {
        return lastKnownGuides;
      } finally {
        clearTimeout(timer);
      }
    },
    {
      freshTtlMs: GUIDE_FRESH_TTL_MS,
      staleTtlMs: GUIDE_STALE_TTL_MS,
      useRedis: false,
    }
  );

  return data;
}
