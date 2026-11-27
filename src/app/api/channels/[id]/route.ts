import { NextResponse } from "next/server";
import { getCachedChannels } from "@/lib/iptv/serverCache";
import { validatePogoOrChutti } from "@/lib/iptv/pogoChuttiValidator";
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
  const rate = await checkDistributedRateLimit(getClientKey(request, "channel-detail"), {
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

    const { customChannelsService } = await import("@/lib/iptv/customChannels");
    const custom = customChannelsService.getById(id);
    if (custom && custom.is_active) {
      const ch = {
        id: custom.id,
        name: custom.name,
        streamUrl: custom.stream_url,
        logo: custom.logo,
        group: custom.category || "Custom",
        country: custom.country || "IN",
        language: custom.language || "English",
        sourceId: "custom",
      };
      const check = validatePogoOrChutti(ch);
      if (check.isTargetChannel && !check.isVisible) {
        return NextResponse.json({ error: "Channel not found" }, { status: 404 });
      }
      return NextResponse.json(
        { channel: ch },
        {
          status: 200,
          headers: {
            "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
            ...buildRateLimitHeaders(rate),
          },
        }
      );
    }

    const result = await getCachedChannels();
    const channel = result.channels.find((c) => c.id === id) ?? null;
    if (!channel) {
      return NextResponse.json({ error: "Channel not found" }, { status: 404 });
    }

    const check = validatePogoOrChutti(channel);
    if (check.isTargetChannel && !check.isVisible) {
      return NextResponse.json({ error: "Channel not found" }, { status: 404 });
    }

    return NextResponse.json(
      { channel },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
          ...buildRateLimitHeaders(rate),
        },
      }
    );
  } catch (err) {
    console.error("[/api/channels/:id] error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
