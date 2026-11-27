import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/admin";
import { customChannelsService } from "@/lib/iptv/customChannels";
import { validateStreamUrlSSRF } from "@/lib/tamil/ssrf";
import {
  buildRateLimitHeaders,
  checkDistributedRateLimit,
  getClientKey,
} from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const rate = await checkDistributedRateLimit(getClientKey(request, "admin-channels"), {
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

  const channels = customChannelsService.getAll(false);
  return NextResponse.json(
    { channels },
    { status: 200, headers: { "Cache-Control": "no-store", ...buildRateLimitHeaders(rate) } }
  );
}

export async function POST(request: Request) {
  const rate = await checkDistributedRateLimit(getClientKey(request, "admin-channels-write"), {
    limit: 30,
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
    const name = typeof body?.name === "string" ? body.name.trim().slice(0, 120) : "";
    const rawUrl = typeof body?.stream_url === "string" ? body.stream_url.trim() : "";
    const logo = typeof body?.logo === "string" ? body.logo.trim().slice(0, 1024) : "";
    const category = typeof body?.category === "string" ? body.category.trim().slice(0, 60) : "Custom";
    const country = typeof body?.country === "string" ? body.country.trim().slice(0, 40) : "IN";
    const language = typeof body?.language === "string" ? body.language.trim().slice(0, 40) : "English";
    const featured = Boolean(body?.featured);

    if (!name || !rawUrl) {
      return NextResponse.json({ error: "Channel Name and Stream URL are required." }, { status: 400 });
    }

    const ssrf = validateStreamUrlSSRF(rawUrl);
    if (!ssrf.valid) {
      return NextResponse.json(
        { error: ssrf.reason || "Invalid or restricted stream URL." },
        { status: 400 }
      );
    }

    const channel = customChannelsService.create({
      name,
      stream_url: ssrf.sanitizedUrl || rawUrl,
      logo,
      category,
      country,
      language,
      featured,
    });

    return NextResponse.json(
      { channel, message: "Channel added successfully." },
      { status: 201, headers: buildRateLimitHeaders(rate) }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to create channel";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const rate = await checkDistributedRateLimit(getClientKey(request, "admin-channels-write"), {
    limit: 30,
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
    const { id, is_active, featured } = body;

    if (!id || typeof id !== "string") {
      return NextResponse.json({ error: "Channel ID is required." }, { status: 400 });
    }

    if (typeof is_active === "boolean") {
      const success = customChannelsService.toggleActive(id, is_active);
      if (!success) return NextResponse.json({ error: "Channel not found." }, { status: 404 });
      return NextResponse.json({ message: `Channel ${is_active ? "activated" : "deactivated"}.` });
    }

    if (typeof featured === "boolean") {
      const success = customChannelsService.toggleFeatured(id, featured);
      if (!success) return NextResponse.json({ error: "Channel not found." }, { status: 404 });
      return NextResponse.json({ message: `Channel ${featured ? "featured" : "unfeatured"}.` });
    }

    return NextResponse.json({ error: "is_active or featured flag required." }, { status: 400 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to update channel";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const rate = await checkDistributedRateLimit(getClientKey(request, "admin-channels-write"), {
    limit: 30,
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
    const { id, name, stream_url, logo, category, country, language, is_active, featured } = body;

    if (!id || typeof id !== "string") {
      return NextResponse.json({ error: "Channel ID is required." }, { status: 400 });
    }

    let sanitizedStreamUrl: string | undefined;
    if (stream_url !== undefined) {
      if (typeof stream_url !== "string" || !stream_url.trim()) {
        return NextResponse.json({ error: "stream_url must be a non-empty string." }, { status: 400 });
      }
      const ssrf = validateStreamUrlSSRF(stream_url.trim());
      if (!ssrf.valid) {
        return NextResponse.json(
          { error: ssrf.reason || "Invalid or restricted stream URL." },
          { status: 400 }
        );
      }
      sanitizedStreamUrl = ssrf.sanitizedUrl || stream_url.trim();
    }

    const updated = customChannelsService.update(id, {
      ...(typeof name === "string" ? { name: name.trim().slice(0, 120) } : {}),
      ...(sanitizedStreamUrl !== undefined ? { stream_url: sanitizedStreamUrl } : {}),
      ...(typeof logo === "string" ? { logo: logo.trim().slice(0, 1024) } : {}),
      ...(typeof category === "string" ? { category: category.trim().slice(0, 60) } : {}),
      ...(typeof country === "string" ? { country: country.trim().slice(0, 40) } : {}),
      ...(typeof language === "string" ? { language: language.trim().slice(0, 40) } : {}),
      ...(typeof is_active === "boolean" ? { is_active } : {}),
      ...(typeof featured === "boolean" ? { featured } : {}),
    });

    if (!updated) {
      return NextResponse.json({ error: "Channel not found." }, { status: 404 });
    }

    return NextResponse.json({ channel: updated, message: "Channel updated successfully." });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to edit channel";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const rate = await checkDistributedRateLimit(getClientKey(request, "admin-channels-write"), {
    limit: 30,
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
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Channel ID is required." }, { status: 400 });
    }

    customChannelsService.delete(id);
    return NextResponse.json({ message: "Channel deleted successfully." });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to delete channel";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
