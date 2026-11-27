import { NextResponse } from "next/server";
import { getCacheStatus } from "@/lib/iptv/serverCache";
import { getDatabasePoolPolicy } from "@/lib/db/pool";
import { getRateLimiterStats } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET() {
  // Fast stateless health endpoint (< 2ms): never triggers upstream playlist fetches or DB locks.
  const mem = process.memoryUsage();
  const cache = getCacheStatus();
  return NextResponse.json(
    {
      status: "ok",
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: Date.now(),
      memory: {
        rssMB: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
        heapUsedMB: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
        heapTotalMB: Math.round((mem.heapTotal / 1024 / 1024) * 10) / 10,
      },
      databasePool: getDatabasePoolPolicy(),
      rateLimiter: getRateLimiterStats(),
      cache,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
