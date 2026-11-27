import { NextResponse } from "next/server";
import { getCachedEnglishChannels } from "@/lib/english/cache";
import {
  buildRateLimitHeaders,
  checkDistributedRateLimit,
  getClientKey,
} from "@/lib/rateLimit";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const rate = await checkDistributedRateLimit(getClientKey(request, "english"), {
    limit: 240,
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
  const query = url.searchParams.get("q")?.toLowerCase().trim() || "";
  const category = url.searchParams.get("category")?.toLowerCase().trim() || "";
  const summaryOnly = url.searchParams.get("fields") === "summary";
  const pageParam = Number.parseInt(url.searchParams.get("page") || "1", 10);
  const limitParam = url.searchParams.get("limit");
  const limit = limitParam ? Math.min(500, Math.max(1, Number.parseInt(limitParam, 10) || 100)) : 0;
  const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;

  try {
    const snapshot = await getCachedEnglishChannels({ force });

    const sourceList = summaryOnly ? snapshot.summaries : snapshot.channels;
    let filtered = sourceList as Array<(typeof snapshot.channels)[number] | (typeof snapshot.summaries)[number]>;

    if (query) {
      filtered = filtered.filter(
        (c) =>
          c.name.toLowerCase().includes(query) ||
          c.normalized_name.includes(query) ||
          c.category.toLowerCase().includes(query) ||
          (c.country && c.country.toLowerCase().includes(query))
      );
    }

    if (category && category !== "all") {
      if (category === "kids-all") {
        filtered = filtered.filter((c) => c.category === "Kids" || c.category === "Animation");
      } else {
        filtered = filtered.filter((c) => c.category.toLowerCase() === category);
      }
    }

    const total = filtered.length;
    let sliced = filtered;
    let hasMore = false;
    if (limit > 0) {
      const start = (page - 1) * limit;
      sliced = filtered.slice(start, start + limit);
      hasMore = start + sliced.length < total;
    }

    return NextResponse.json(
      {
        channels: sliced,
        total,
        page,
        hasMore,
        verifiedCount: snapshot.stats.verified_channels,
        lastUpdated: snapshot.stats.last_health_scan_at || snapshot.stats.last_sync_at,
        stats: {
          lastChecked: snapshot.stats.last_health_scan_at,
          availabilityRate: snapshot.stats.availability_rate,
          averageLatencyMs: snapshot.stats.average_latency_ms,
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
          ...buildRateLimitHeaders(rate),
        },
      }
    );
  } catch (err) {
    console.error("[/api/english/channels] error:", err);
    return NextResponse.json({ error: "Failed to load English channels." }, { status: 500 });
  }
}
