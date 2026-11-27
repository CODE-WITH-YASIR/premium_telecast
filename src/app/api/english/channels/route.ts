import { NextResponse } from "next/server";
import { englishStore } from "@/lib/english/store";
import { checkRateLimit, getClientKey } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const rate = checkRateLimit(getClientKey(request), { limit: 120, windowMs: 60_000 });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  const url = new URL(request.url);
  const force = url.searchParams.get("force") === "true";
  const query = url.searchParams.get("q")?.toLowerCase().trim() || "";
  const category = url.searchParams.get("category")?.toLowerCase().trim() || "";

  if (force) {
    englishStore.reloadFromDisk();
  }

  try {
    let channels = englishStore.getAllChannels(true);
    const stats = englishStore.getSyncStats();

    if (query) {
      channels = channels.filter(
        (c) =>
          c.name.toLowerCase().includes(query) ||
          c.normalized_name.includes(query) ||
          c.category.toLowerCase().includes(query) ||
          (c.country && c.country.toLowerCase().includes(query))
      );
    }

    if (category && category !== "all") {
      if (category === "kids-all") {
        channels = channels.filter((c) => c.category === "Kids" || c.category === "Animation");
      } else {
        channels = channels.filter((c) => c.category.toLowerCase() === category);
      }
    }

    return NextResponse.json(
      {
        channels,
        total: channels.length,
        verifiedCount: stats.verified_channels,
        lastUpdated: stats.last_health_scan_at || stats.last_sync_at,
        stats: {
          lastChecked: stats.last_health_scan_at,
          availabilityRate: stats.availability_rate,
          averageLatencyMs: stats.average_latency_ms,
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=300",
        },
      }
    );
  } catch (err) {
    console.error("[/api/english/channels] error:", err);
    return NextResponse.json({ error: "Failed to load English channels." }, { status: 500 });
  }
}
