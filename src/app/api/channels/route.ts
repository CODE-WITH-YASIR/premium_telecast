import { NextResponse } from "next/server";
import { getCachedChannels } from "@/lib/iptv/serverCache";
import {
  filterByCategorySlug,
  filterByCountrySlug,
  filterByLanguageSlug,
  searchChannels,
} from "@/lib/iptv/selectors";
import { filterStrictPogoAndChutti } from "@/lib/iptv/pogoChuttiValidator";
import {
  buildRateLimitHeaders,
  checkDistributedRateLimit,
  getClientKey,
} from "@/lib/rateLimit";
import type { Channel } from "@/lib/iptv/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function toChannelSummary(ch: Channel) {
  return {
    id: ch.id,
    name: ch.name,
    streamUrl: ch.streamUrl,
    ...(ch.logo ? { logo: ch.logo } : {}),
    ...(ch.group ? { group: ch.group } : {}),
    ...(ch.country ? { country: ch.country } : {}),
    ...(ch.language ? { language: ch.language } : {}),
    ...(ch.tvgId ? { tvgId: ch.tvgId } : {}),
    sourceId: ch.sourceId,
  };
}

// Per-process memoized merged/sanitized arrays keyed by upstream fetchedAt + custom count
let memoKey = "";
let memoSanitized: Channel[] = [];
let memoPrioritized: Channel[] = [];
let memoSanitizedSummaries: ReturnType<typeof toChannelSummary>[] = [];
let memoPrioritizedSummaries: ReturnType<typeof toChannelSummary>[] = [];

export async function GET(request: Request) {
  const rate = await checkDistributedRateLimit(getClientKey(request, "channels"), {
    limit: 180,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: buildRateLimitHeaders(rate) }
    );
  }

  const url = new URL(request.url);
  const force = url.searchParams.get("force") === "true";
  const query = url.searchParams.get("q")?.trim() || "";
  const category = url.searchParams.get("category")?.trim() || "";
  const country = url.searchParams.get("country")?.trim() || "";
  const language = url.searchParams.get("language")?.trim() || "";
  const prioritizeHttps = url.searchParams.get("prioritizeHttps") === "1";
  const summaryOnly = url.searchParams.get("fields") === "summary";
  const pageParam = Number.parseInt(url.searchParams.get("page") || "1", 10);
  const limitParam = url.searchParams.get("limit");
  const limit = limitParam ? Math.min(2000, Math.max(1, Number.parseInt(limitParam, 10) || 240)) : 0;
  const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;

  try {
    const result = await getCachedChannels({ force });

    const compactSourceResults = result.sourceResults.map((s) => ({
      sourceId: s.sourceId,
      channels: [],
      channelCount: s.channelCount ?? s.channels.length,
      skippedEntries: s.skippedEntries,
      error: s.error,
    }));

    if (result.totalFailure) {
      return NextResponse.json(
        {
          channels: [],
          total: 0,
          page: 1,
          hasMore: false,
          lastUpdated: null,
          error: "Unable to reach any configured IPTV playlist source.",
          sourceResults: compactSourceResults,
        },
        { status: 503, headers: buildRateLimitHeaders(rate) }
      );
    }

    let customChannelsList: Channel[] = [];
    try {
      const { customChannelsService } = await import("@/lib/iptv/customChannels");
      const customs = customChannelsService.getAll(true);
      customChannelsList = customs.map((c) => ({
        id: c.id,
        name: c.name,
        streamUrl: c.stream_url,
        logo: c.logo,
        group: c.category || "Custom",
        country: c.country || "US",
        language: c.language || "English",
        sourceId: "custom",
      }));
    } catch (e) {
      console.warn("Could not load custom channels:", e);
    }

    const customSig = customChannelsList.map((c) => `${c.id}:${c.streamUrl}`).join("|");
    const nextMemoKey = `${result.fetchedAt}::${result.channels.length}::${customSig}`;

    if (memoKey !== nextMemoKey) {
      const seenStreamUrls = new Set(
        customChannelsList.map((c) => c.streamUrl.trim().toLowerCase())
      );
      const mergedChannels: Channel[] = [
        ...customChannelsList,
        ...result.channels.filter((c) => !seenStreamUrls.has(c.streamUrl.trim().toLowerCase())),
      ];
      memoSanitized = filterStrictPogoAndChutti(mergedChannels);

      const httpsList: Channel[] = [];
      const httpList: Channel[] = [];
      for (const ch of memoSanitized) {
        if (ch.streamUrl.startsWith("https://")) {
          httpsList.push(ch);
        } else {
          httpList.push(ch);
        }
      }
      memoPrioritized = [...httpsList, ...httpList];
      memoSanitizedSummaries = memoSanitized.map(toChannelSummary);
      memoPrioritizedSummaries = memoPrioritized.map(toChannelSummary);
      memoKey = nextMemoKey;
    }

    // Fast pre-computed slice path when no search/facet filters are requested
    const hasFilters = Boolean(query || category || country || language);
    if (!hasFilters) {
      const baseList = summaryOnly
        ? prioritizeHttps
          ? memoPrioritizedSummaries
          : memoSanitizedSummaries
        : prioritizeHttps
          ? memoPrioritized
          : memoSanitized;

      const total = baseList.length;
      const start = limit > 0 ? (page - 1) * limit : 0;
      const sliced = limit > 0 ? baseList.slice(start, start + limit) : baseList;
      const hasMore = limit > 0 ? start + sliced.length < total : false;

      return NextResponse.json(
        {
          channels: sliced,
          total,
          page,
          limit: limit || total,
          hasMore,
          lastUpdated: result.fetchedAt,
          sourceResults: compactSourceResults,
          error: null,
        },
        {
          status: 200,
          headers: {
            "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
            ...buildRateLimitHeaders(rate),
          },
        }
      );
    }

    let filtered = prioritizeHttps ? memoPrioritized : memoSanitized;
    if (query) filtered = searchChannels(filtered, query);
    if (category) filtered = filterByCategorySlug(filtered, category);
    if (country) filtered = filterByCountrySlug(filtered, country);
    if (language) filtered = filterByLanguageSlug(filtered, language);

    const total = filtered.length;
    const start = limit > 0 ? (page - 1) * limit : 0;
    const sliced = limit > 0 ? filtered.slice(start, start + limit) : filtered;
    const hasMore = limit > 0 ? start + sliced.length < total : false;

    return NextResponse.json(
      {
        channels: summaryOnly ? sliced.map(toChannelSummary) : sliced,
        total,
        page,
        limit: limit || total,
        hasMore,
        lastUpdated: result.fetchedAt,
        sourceResults: compactSourceResults,
        error: null,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
          ...buildRateLimitHeaders(rate),
        },
      }
    );
  } catch (err) {
    console.error("[/api/channels] unexpected error:", err);
    return NextResponse.json(
      {
        channels: [],
        total: 0,
        page: 1,
        hasMore: false,
        lastUpdated: null,
        error: "Internal server error.",
        sourceResults: [],
      },
      { status: 500 }
    );
  }
}
