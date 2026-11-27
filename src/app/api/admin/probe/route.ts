import { NextResponse } from "next/server";
import { probeStreamHealth } from "@/lib/tamil/checker";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const streamUrl = typeof body?.stream_url === "string" ? body.stream_url.trim() : "";

    if (!streamUrl) {
      return NextResponse.json({ error: "stream_url is required." }, { status: 400 });
    }

    const result = await probeStreamHealth(`admin_probe_${Date.now()}`, streamUrl);
    return NextResponse.json({ result });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to probe stream";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
