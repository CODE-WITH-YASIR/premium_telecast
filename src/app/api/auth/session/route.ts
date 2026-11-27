import { NextResponse } from "next/server";
import { ADMIN_EMAIL, isUserAdmin } from "@/lib/admin";
import {
  SESSION_COOKIE_NAME,
  extractBearerOrCookieToken,
  signSessionToken,
  verifySessionToken,
} from "@/lib/auth/session";
import {
  buildRateLimitHeaders,
  checkDistributedRateLimit,
  getClientKey,
} from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const COOKIE_MAX_AGE = 7 * 24 * 60 * 60;

export async function GET(request: Request) {
  const rate = await checkDistributedRateLimit(getClientKey(request, "auth"), {
    limit: 60,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many authentication requests" },
      { status: 429, headers: buildRateLimitHeaders(rate) }
    );
  }

  const token = extractBearerOrCookieToken(request);
  const session = verifySessionToken(token);

  if (!session) {
    return NextResponse.json(
      { authenticated: false, user: null, token: null },
      { status: 200, headers: { "Cache-Control": "no-store", ...buildRateLimitHeaders(rate) } }
    );
  }

  return NextResponse.json(
    {
      authenticated: true,
      user: {
        id: session.uid,
        email: session.email,
        name: session.name,
        role: session.role,
      },
      token,
    },
    { status: 200, headers: { "Cache-Control": "no-store", ...buildRateLimitHeaders(rate) } }
  );
}

export async function POST(request: Request) {
  const rate = await checkDistributedRateLimit(getClientKey(request, "auth-write"), {
    limit: 30,
    windowMs: 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please retry shortly." },
      { status: 429, headers: buildRateLimitHeaders(rate) }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      email?: string;
      name?: string;
      password?: string;
    };

    if (body.action === "logout") {
      const res = NextResponse.json(
        { authenticated: false, user: null, token: null },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
      res.cookies.set(SESSION_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 0,
      });
      return res;
    }

    const rawEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!rawEmail || !rawEmail.includes("@") || rawEmail.length > 160) {
      return NextResponse.json(
        { error: "Valid email address is required." },
        { status: 400, headers: buildRateLimitHeaders(rate) }
      );
    }

    const wantsAdmin = isUserAdmin(rawEmail);
    const configuredPasscode = process.env.ADMIN_PASSCODE;
    if (wantsAdmin && configuredPasscode) {
      if (!body.password || body.password !== configuredPasscode) {
        return NextResponse.json(
          { error: "Invalid administrator credentials." },
          { status: 401, headers: { "Cache-Control": "no-store", ...buildRateLimitHeaders(rate) } }
        );
      }
    }

    const role: "user" | "admin" = wantsAdmin ? "admin" : "user";
    const safeName =
      (typeof body.name === "string" && body.name.trim().slice(0, 80)) ||
      (wantsAdmin && rawEmail === ADMIN_EMAIL.toLowerCase() ? "Mohamed Yasir" : rawEmail.split("@")[0] || "Viewer");

    const uid = wantsAdmin
      ? "usr_admin"
      : `usr_${Buffer.from(rawEmail).toString("base64url").slice(0, 16)}`;

    const user = { id: uid, email: rawEmail, name: safeName, role };
    const token = signSessionToken(user, COOKIE_MAX_AGE);

    const res = NextResponse.json(
      { authenticated: true, user, token },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          ...buildRateLimitHeaders(rate),
        },
      }
    );

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: COOKIE_MAX_AGE,
    });

    return res;
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }
}
