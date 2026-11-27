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
  const rate = await checkDistributedRateLimit(getClientKey(request, "admin-tamil-sync"), {
    limit: 5,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Sync rate limit reached. Try again shortly." },
      { status: 429, headers: buildRateLimitHeaders(rate) }
    );
  }

  const auth = requireAdminRequest(request);
  if (!auth.authorized && auth.errorResponse) return auth.errorResponse;

  const acquired = await acquireDistributedLock("tamil_playlist_sync", 180_000);
  if (!acquired) {
    return NextResponse.json(
      { error: "A Tamil playlist synchronization job is already in progress." },
      { status: 409, headers: buildRateLimitHeaders(rate) }
    );
  }

  try {
    invalidateTamilCache();
    const stats = await TamilHealthEngine.syncPlaylist({ forceScan: true });

    return NextResponse.json(
      {
        message: "Tamil channel synchronization and health scan triggered successfully.",
        stats,
      },
      { status: 200, headers: buildRateLimitHeaders(rate) }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Sync error";
    return NextResponse.json({ error: msg }, { status: 500 });
  } finally {
    await releaseDistributedLock("tamil_playlist_sync");
  }
}
