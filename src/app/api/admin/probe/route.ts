import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/admin";
import { probeStreamHealth } from "@/lib/tamil/checker";
import { validateStreamUrlSSRF } from "@/lib/tamil/ssrf";
import {
  buildRateLimitHeaders,
  checkDistributedRateLimit,
  getClientKey,
} from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const rate = await checkDistributedRateLimit(getClientKey(request, "admin-probe"), {
    limit: 20,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many probe requests" },
      { status: 429, headers: buildRateLimitHeaders(rate) }
    );
  }

  const auth = requireAdminRequest(request);
  if (!auth.authorized && auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const streamUrl = typeof body?.stream_url === "string" ? body.stream_url.trim() : "";

    if (!streamUrl) {
      return NextResponse.json({ error: "stream_url is required." }, { status: 400 });
    }

    const ssrf = validateStreamUrlSSRF(streamUrl);
    if (!ssrf.valid) {
      return NextResponse.json(
        { error: ssrf.reason || "Stream URL rejected by SSRF policy." },
        { status: 400 }
      );
    }

    const result = await probeStreamHealth(`admin_probe_${Date.now()}`, ssrf.sanitizedUrl || streamUrl);
    return NextResponse.json({ result }, { status: 200, headers: buildRateLimitHeaders(rate) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to probe stream";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
