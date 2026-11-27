import "server-only";
import { IPTV_ORG_GUIDES_URL } from "./config";

export interface EpgGuideEntry {
  channel: string;
  site: string;
  site_name: string;
  lang: string;
}

let cachedGuidesMap: Map<string, EpgGuideEntry> | null = null;
let cachedAt = 0;
const GUIDE_TTL_MS = 60 * 60 * 1000; // 1 hour

export async function getEpgGuidesMap(): Promise<Map<string, EpgGuideEntry>> {
  if (cachedGuidesMap && Date.now() - cachedAt < GUIDE_TTL_MS) {
    return cachedGuidesMap;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    const res = await fetch(IPTV_ORG_GUIDES_URL, {
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);

    if (!res.ok) {
      return cachedGuidesMap ?? new Map();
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

    cachedGuidesMap = map;
    cachedAt = Date.now();
    return map;
  } catch {
    return cachedGuidesMap ?? new Map();
  }
}
