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
  const rate = await checkDistributedRateLimit(getClientKey(request, "admin-tamil-health"), {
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
    const stats = tamilStore.getSyncStats();
    const channels = tamilStore.getAllChannels(false);
    const streams = tamilStore.getAllStreams();
    const recentChecks = tamilStore.getHealthChecks(undefined, 30);

    return NextResponse.json(
      {
        stats,
        channels,
        streams,
        recentChecks,
      },
      { status: 200, headers: { "Cache-Control": "no-store", ...buildRateLimitHeaders(rate) } }
    );
  } catch (err) {
    console.error("[/api/admin/tamil/health] error:", err);
    return NextResponse.json({ error: "Failed to retrieve health dashboard data" }, { status: 500 });
  }
}
