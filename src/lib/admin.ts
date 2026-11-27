import { NextResponse } from "next/server";
import { extractBearerOrCookieToken, verifySessionToken, type SignedSessionPayload } from "./auth/session";

/**
 * Server-side administrative authorization helpers.
 * Checks against ADMIN_EMAIL allowlist configured in environment variables (.env.local).
 */

export const ADMIN_EMAIL: string =
  process.env.ADMIN_EMAIL || "mohamedyasir2000@gmail.com";

/**
 * Checks if a given email has administrative privileges.
 * Performs safe, case-insensitive string matching.
 */
export function isUserAdmin(email?: string | null): boolean {
  if (!email || typeof email !== "string") return false;
  return email.toLowerCase().trim() === ADMIN_EMAIL.toLowerCase().trim();
}

export interface AdminAuthResult {
  authorized: boolean;
  session: SignedSessionPayload | null;
  errorResponse?: NextResponse;
}

/**
 * Enforces signed session verification + ADMIN_EMAIL role check on all /api/admin/* endpoints.
 */
export function requireAdminRequest(request: Request): AdminAuthResult {
  const token = extractBearerOrCookieToken(request);
  if (!token) {
    return {
      authorized: false,
      session: null,
      errorResponse: NextResponse.json(
        { error: "Authentication required. Missing valid session token." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }

  const session = verifySessionToken(token);
  if (!session) {
    return {
      authorized: false,
      session: null,
      errorResponse: NextResponse.json(
        { error: "Invalid or expired session token." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }

  if (session.role !== "admin" || !isUserAdmin(session.email)) {
    return {
      authorized: false,
      session,
      errorResponse: NextResponse.json(
        { error: "Forbidden: administrator privileges required." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }

  return { authorized: true, session };
}
