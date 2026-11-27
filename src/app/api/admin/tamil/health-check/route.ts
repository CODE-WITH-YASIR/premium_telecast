import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/admin";
import { acquireDistributedLock, releaseDistributedLock } from "@/lib/cache/distributedCache";
import { TamilHealthEngine } from "@/lib/tamil/engine";
import { invalidateTamilCache } from "@/lib/tamil/cache";
import {
  buildRateLimitHeaders,
  checkDistributedRateLimit,
  getClientKey,
} from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const rate = await checkDistributedRateLimit(getClientKey(request, "admin-tamil-healthcheck"), {
    limit: 10,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Health scan rate limit reached." },
      { status: 429, headers: buildRateLimitHeaders(rate) }
    );
  }

  const auth = requireAdminRequest(request);
  if (!auth.authorized && auth.errorResponse) return auth.errorResponse;

  let body: { streamId?: string; channelId?: string } = {};
  try {
    body = await request.json();
  } catch {
    // Body is optional
  }

  const isGlobalScan = !body.streamId && !body.channelId;
  if (isGlobalScan) {
    const acquired = await acquireDistributedLock("tamil_health_scan", 180_000);
    if (!acquired) {
      return NextResponse.json(
        { error: "A global stream health scan is already running." },
        { status: 409, headers: buildRateLimitHeaders(rate) }
      );
    }
  }

  try {
    invalidateTamilCache();
    const stats = await TamilHealthEngine.runHealthScan({
      streamId: body.streamId,
      channelId: body.channelId,
    });

    return NextResponse.json(
      {
        message: "Health scan completed.",
        stats,
      },
      { status: 200, headers: buildRateLimitHeaders(rate) }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Health check error";
    return NextResponse.json({ error: msg }, { status: 500 });
  } finally {
    if (isGlobalScan) {
      await releaseDistributedLock("tamil_health_scan");
    }
  }
}
