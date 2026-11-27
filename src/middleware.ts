import { NextResponse, type NextRequest } from "next/server";

/**
 * Global Edge Security & CORS Middleware.
 *
 * - Applies strict HTTP hardening headers across all HTML and API responses.
 * - Handles API CORS allowlist cleanly without reflecting untrusted origins with credentials.
 */

function isAllowedOrigin(origin: string): boolean {
  if (!origin) return false;
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://premium-telecast.vercel.app").replace(/\/$/, "");
  if (origin === siteUrl) return true;
  if (origin.startsWith("http://localhost:") || origin.startsWith("http://127.0.0.1:")) {
    return true;
  }
  return origin.endsWith(".vercel.app") && origin.includes("premium-telecast");
}

function applySecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=()"
  );
  if (process.env.NODE_ENV === "production") {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload"
    );
  }
  return response;
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const origin = request.headers.get("origin") || "";

  // Handle CORS preflight cleanly for API routes
  if (pathname.startsWith("/api/") && request.method === "OPTIONS") {
    const res = new NextResponse(null, { status: 204 });
    if (origin && isAllowedOrigin(origin)) {
      res.headers.set("Access-Control-Allow-Origin", origin);
      res.headers.set("Access-Control-Allow-Credentials", "true");
    } else {
      res.headers.set("Access-Control-Allow-Origin", "*");
    }
    res.headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    res.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
    res.headers.set("Access-Control-Max-Age", "86400");
    return applySecurityHeaders(res);
  }

  const res = NextResponse.next();

  if (pathname.startsWith("/api/")) {
    if (origin && isAllowedOrigin(origin)) {
      res.headers.set("Access-Control-Allow-Origin", origin);
      res.headers.set("Access-Control-Allow-Credentials", "true");
      res.headers.set("Vary", "Origin");
    } else if (pathname.startsWith("/api/channels") || pathname.startsWith("/api/tamil/") || pathname.startsWith("/api/english/") || pathname.startsWith("/api/epg") || pathname === "/api/health") {
      // Public read-only catalog APIs allow cross-origin GETs safely without credentials
      res.headers.set("Access-Control-Allow-Origin", "*");
    }
  }

  return applySecurityHeaders(res);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
