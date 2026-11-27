import type { PlaylistSource } from "./types";

/**
 * Configured M3U/M3U8 playlist sources.
 *
 * Defaults to the public iptv-org index playlist (real, publicly listed
 * channels — https://github.com/iptv-org/iptv). Override with the
 * IPTV_PLAYLIST_SOURCES env var: a comma-separated list of "id:label:url"
 * triplets, e.g.
 *
 *   IPTV_PLAYLIST_SOURCES="in:India:https://iptv-org.github.io/iptv/countries/in.m3u,us:United States:https://iptv-org.github.io/iptv/countries/us.m3u"
 *
 * This is intentionally server-only (no NEXT_PUBLIC_ prefix): the playlist is
 * fetched once, server-side, and cached — see lib/iptv/serverCache.ts — and
 * served to clients via /api/channels rather than every browser fetching the
 * raw M3U source directly. Multiple sources are fetched independently and
 * merged — one source failing or timing out never drops channels
 * successfully loaded from another.
 */
function parseSourcesFromEnv(raw: string | undefined): PlaylistSource[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [id, label, ...urlParts] = entry.split(":");
      const url = urlParts.join(":"); // rejoin in case the URL itself contains ':'
      return { id: id ?? "", label: label ?? id ?? "", url };
    })
    .filter((s) => s.id && s.url);
}

const DEFAULT_SOURCES: PlaylistSource[] = [
  // Tamil Sources
  {
    id: "iptv-org-tamil",
    label: "IPTV-Org — Tamil Language",
    url: "https://iptv-org.github.io/iptv/languages/tam.m3u",
  },
  {
    id: "iptv-org-tamil-tn",
    label: "IPTV-Org — Tamil Nadu (in-tn)",
    url: "https://iptv-org.github.io/iptv/subdivisions/in-tn.m3u",
  },
  // English Source
  {
    id: "iptv-org-english",
    label: "IPTV-Org — English Language",
    url: "https://iptv-org.github.io/iptv/languages/eng.m3u",
  },
  // Global Category Sources
  {
    id: "iptv-org-kids",
    label: "IPTV-Org — Kids Channels",
    url: "https://iptv-org.github.io/iptv/categories/kids.m3u",
  },
  {
    id: "iptv-org-animation",
    label: "IPTV-Org — Animation Channels",
    url: "https://iptv-org.github.io/iptv/categories/animation.m3u",
  },
  {
    id: "iptv-org-movies",
    label: "IPTV-Org — Movies Channels",
    url: "https://iptv-org.github.io/iptv/categories/movies.m3u",
  },
  {
    id: "iptv-org-entertainment",
    label: "IPTV-Org — Entertainment Channels",
    url: "https://iptv-org.github.io/iptv/categories/entertainment.m3u",
  },
  {
    id: "iptv-org-music",
    label: "IPTV-Org — Music Channels",
    url: "https://iptv-org.github.io/iptv/categories/music.m3u",
  },
  {
    id: "iptv-org-news",
    label: "IPTV-Org — News Channels",
    url: "https://iptv-org.github.io/iptv/categories/news.m3u",
  },
  {
    id: "iptv-org-sports",
    label: "IPTV-Org — Sports Channels",
    url: "https://iptv-org.github.io/iptv/categories/sports.m3u",
  },
  {
    id: "iptv-org-documentary",
    label: "IPTV-Org — Documentary Channels",
    url: "https://iptv-org.github.io/iptv/categories/documentary.m3u",
  },
  {
    id: "iptv-org-family",
    label: "IPTV-Org — Family Channels",
    url: "https://iptv-org.github.io/iptv/categories/family.m3u",
  },
  {
    id: "iptv-org-india",
    label: "IPTV-Org — India Channels",
    url: "https://iptv-org.github.io/iptv/countries/in.m3u",
  },
  {
    id: "iptv-org-index",
    label: "IPTV-Org — All Channels",
    url: "https://iptv-org.github.io/iptv/index.m3u",
  },
];

const envSources = parseSourcesFromEnv(process.env.IPTV_PLAYLIST_SOURCES);
export const PLAYLIST_SOURCES: PlaylistSource[] = envSources.length > 0 ? envSources : DEFAULT_SOURCES;

/**
 * Optional EPG (XMLTV) source & iptv-org EPG repository metadata.
 * NEXT_PUBLIC_-prefixed deliberately: the guide page (a client component)
 * reads this directly.
 */
export const EPG_SOURCE_URL = process.env.NEXT_PUBLIC_EPG_URL || "";
export const EPG_REPO_URL = "https://github.com/iptv-org/epg";
export const IPTV_ORG_GUIDES_URL = "https://iptv-org.github.io/api/guides.json";

export const FETCH_TIMEOUT_MS = 12_000;
export const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const AUTO_REFRESH_INTERVAL_MS = 60 * 1000; // 60 seconds
export const HISTORY_LIMIT = 50;
