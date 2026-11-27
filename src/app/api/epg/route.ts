import { NextResponse } from "next/server";
import { getEpgGuidesMap } from "@/lib/iptv/epg";
import { EPG_REPO_URL } from "@/lib/iptv/config";
import { checkRateLimit, getClientKey } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const rate = checkRateLimit(getClientKey(request), { limit: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const url = new URL(request.url);
  const tvgIdsParam = url.searchParams.get("ids") || "";
  const ids = tvgIdsParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 100);

  const map = await getEpgGuidesMap();
  const matches: Record<string, { site: string; site_name: string; lang: string }> = {};

  for (const rawId of ids) {
    const base = rawId.split("@")[0]?.toLowerCase() || rawId.toLowerCase();
    const hit = map.get(base);
    if (hit) {
      matches[rawId] = { site: hit.site, site_name: hit.site_name, lang: hit.lang };
    }
  }

  return NextResponse.json(
    {
      repo: EPG_REPO_URL,
      totalIndexedChannels: map.size,
      matches,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    }
  );
}
