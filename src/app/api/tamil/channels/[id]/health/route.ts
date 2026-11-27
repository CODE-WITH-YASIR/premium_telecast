import { NextResponse } from "next/server";
import { tamilStore } from "@/lib/tamil/store";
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
  const rate = await checkDistributedRateLimit(getClientKey(request, "tamil-health"), {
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
    const channel = tamilStore.getChannelById(id);

    if (!channel) {
      return NextResponse.json({ error: "Tamil channel not found" }, { status: 404 });
    }

    return NextResponse.json(
      {
        id: channel.id,
        name: channel.name,
        verified: channel.verified,
        health_status: channel.health_status,
        health_score: channel.health_score,
        latency_ms: channel.latency_ms,
        last_checked_at: channel.last_checked_at,
        last_success_at: channel.last_success_at,
        resolution: channel.resolution,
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
    console.error("[/api/tamil/channels/:id/health] error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
