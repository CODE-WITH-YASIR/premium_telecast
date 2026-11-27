import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/admin";
import { tamilStore } from "@/lib/tamil/store";
import {
  buildRateLimitHeaders,
  checkDistributedRateLimit,
  getClientKey,
} from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const rate = await checkDistributedRateLimit(getClientKey(request, "admin-tamil-failed"), {
    limit: 60,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: buildRateLimitHeaders(rate) }
    );
  }

  const auth = requireAdminRequest(request);
  if (!auth.authorized && auth.errorResponse) return auth.errorResponse;

  try {
    const streams = tamilStore.getAllStreams();
    const channels = tamilStore.getAllChannels(false);
    const channelMap = new Map(channels.map((c) => [c.id, c]));

    const failedStreams = streams
      .filter((s) => s.health_status === "OFFLINE" || s.health_status === "DEGRADED")
      .map((s) => ({
        stream: s,
        channel: channelMap.get(s.channel_id) || null,
        checks: tamilStore.getHealthChecks(s.id, 5),
      }));

    const failureBreakdown: Record<string, number> = {};
    for (const fs of failedStreams) {
      const reason = fs.stream.failure_reason || "UNKNOWN";
      failureBreakdown[reason] = (failureBreakdown[reason] || 0) + 1;
    }

    return NextResponse.json(
      {
        failedStreams,
        failureBreakdown,
        totalFailed: failedStreams.length,
      },
      { status: 200, headers: { "Cache-Control": "no-store", ...buildRateLimitHeaders(rate) } }
    );
  } catch (err) {
    console.error("[/api/admin/tamil/failed] error:", err);
    return NextResponse.json({ error: "Failed to retrieve failed stream diagnostics" }, { status: 500 });
  }
}
