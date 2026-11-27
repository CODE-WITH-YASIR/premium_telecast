import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/admin";
import { tamilStore } from "@/lib/tamil/store";
import { invalidateTamilCache } from "@/lib/tamil/cache";
import {
  buildRateLimitHeaders,
  checkDistributedRateLimit,
  getClientKey,
} from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function PUT(request: Request) {
  const rate = await checkDistributedRateLimit(getClientKey(request, "admin-tamil-channels"), {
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
    const body = await request.json();
    const { channelId, streamId, active } = body;

    if (typeof active !== "boolean") {
      return NextResponse.json({ error: "active boolean flag is required" }, { status: 400 });
    }

    invalidateTamilCache();

    if (channelId) {
      const ok = tamilStore.toggleChannelActive(channelId, active);
      if (!ok) return NextResponse.json({ error: "Channel not found" }, { status: 404 });
      return NextResponse.json({ message: `Channel ${active ? "enabled" : "disabled"}` });
    }

    if (streamId) {
      const ok = tamilStore.toggleStreamActive(streamId, active);
      if (!ok) return NextResponse.json({ error: "Stream not found" }, { status: 404 });
      return NextResponse.json({ message: `Stream ${active ? "enabled" : "disabled"}` });
    }

    return NextResponse.json({ error: "channelId or streamId required" }, { status: 400 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Update failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
