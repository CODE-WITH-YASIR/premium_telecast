import { NextResponse } from "next/server";
import { englishStore } from "@/lib/english/store";
import {
  buildRateLimitHeaders,
  checkDistributedRateLimit,
  getClientKey,
} from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const rate = await checkDistributedRateLimit(getClientKey(request, "english-detail"), {
    limit: 240,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: buildRateLimitHeaders(rate) }
    );
  }

  try {
    const { id } = await params;
    const channel = englishStore.getChannelById(id);

    if (!channel) {
      return NextResponse.json({ error: "English channel not found" }, { status: 404 });
    }

    return NextResponse.json(
      {
        channel: {
          id: channel.id,
          name: channel.name,
          logo_url: channel.logo_url,
          category: channel.category,
          language: channel.language,
          country: channel.country,
          source_url: channel.source_url,
          verified: channel.verified,
          featured: channel.featured,
          health_status: channel.health_status,
          health_score: channel.health_score,
          last_checked_at: channel.last_checked_at,
          latency_ms: channel.latency_ms,
          resolution: channel.resolution,
          streams: channel.streams?.map((s) => ({
            id: s.id,
            stream_url: s.stream_url,
            health_status: s.health_status,
            health_score: s.health_score,
            resolution: s.resolution,
            latency_ms: s.latency_ms,
          })),
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
          ...buildRateLimitHeaders(rate),
        },
      }
    );
  } catch (err) {
    console.error("[/api/english/channels/:id] error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
