import "server-only";

/**
 * Database Connection & Pool Configuration Telemetry.
 *
 * Current runtime persistence:
 * - Public Tamil & English verified catalogs load from pre-verified snapshots (`data/*.json`)
 *   and L1/Redis caches, delivering 0 database queries per page view.
 * - User favorites & watch history run client-side (localStorage) by default, requiring 0
 *   database sockets for guest viewers.
 *
 * Production Postgres Scaling Readiness (`DATABASE_URL` / PgBouncer):
 * - When Postgres is attached (e.g. Supabase / Neon / AWS RDS Proxy), queries MUST traverse a
 *   transaction-mode connection pooler (port 6543) with bounded per-instance `max` pool size so
 *   100+ horizontally scaled serverless functions never exhaust Postgres `max_connections`.
 */

export interface DatabasePoolPolicy {
  configured: boolean;
  mode: "snapshot+cache" | "postgres-pooled";
  poolMaxPerInstance: number;
  idleTimeoutMs: number;
  connectionTimeoutMs: number;
  statementTimeoutMs: number;
  pgBouncerTransactionMode: boolean;
}

export function getDatabasePoolPolicy(): DatabasePoolPolicy {
  const dbUrl = process.env.DATABASE_URL || "";
  const configured = Boolean(dbUrl.trim());
  const isPoolerUrl =
    dbUrl.includes("pooler") || dbUrl.includes("pgbouncer=true") || dbUrl.includes(":6543");

  return {
    configured,
    mode: configured ? "postgres-pooled" : "snapshot+cache",
    poolMaxPerInstance: Number(process.env.DB_POOL_MAX || "10"),
    idleTimeoutMs: Number(process.env.DB_IDLE_TIMEOUT_MS || "20000"),
    connectionTimeoutMs: Number(process.env.DB_CONNECT_TIMEOUT_MS || "5000"),
    statementTimeoutMs: Number(process.env.DB_STATEMENT_TIMEOUT_MS || "8000"),
    pgBouncerTransactionMode: isPoolerUrl,
  };
}
