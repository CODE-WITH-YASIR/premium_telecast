-- ==============================================================================
-- NIYAN LIVE STREAM — PRODUCTION POSTGRESQL SCHEMA (10,000+ Concurrent Viewers)
-- Designed for Supabase / Neon / PostgreSQL 15+ behind PgBouncer Transaction Pool
-- Separates read-heavy public catalog data from isolated high-write user state.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ------------------------------------------------------------------------------
-- 1. PUBLIC CHANNEL CATALOG (Cached at CDN & Redis; rarely written except via cron)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS channels (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  tvg_id          TEXT,
  logo_url        TEXT,
  language        TEXT NOT NULL DEFAULT 'English',
  category        TEXT NOT NULL DEFAULT 'General',
  country         TEXT NOT NULL DEFAULT 'Global',
  resolution      TEXT,
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  verified        BOOLEAN NOT NULL DEFAULT FALSE,
  featured        BOOLEAN NOT NULL DEFAULT FALSE,
  health_status   TEXT NOT NULL DEFAULT 'PROBATION', -- ONLINE | DEGRADED | OFFLINE | PROBATION
  health_score    SMALLINT NOT NULL DEFAULT 0,
  primary_stream_id TEXT,
  source_url      TEXT,
  latency_ms      INTEGER,
  last_checked_at TIMESTAMPTZ,
  last_success_at TIMESTAMPTZ,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Covering & composite indexes avoid seq scans on language + category tabs
CREATE INDEX IF NOT EXISTS idx_channels_public_browse
  ON channels (language, category, featured DESC, health_score DESC, name)
  WHERE active = TRUE AND verified = TRUE;

-- Trigram GIN index accelerates ILIKE '%search%' across 10,000+ channels (< 5ms)
CREATE INDEX IF NOT EXISTS idx_channels_name_trgm
  ON channels USING GIN (normalized_name gin_trgm_ops);

CREATE TABLE IF NOT EXISTS channel_streams (
  id                    TEXT PRIMARY KEY,
  channel_id            TEXT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  stream_url            TEXT NOT NULL,
  protocol              TEXT NOT NULL DEFAULT 'https',
  cors_verified         BOOLEAN NOT NULL DEFAULT FALSE,
  health_status         TEXT NOT NULL DEFAULT 'PROBATION',
  health_score          SMALLINT NOT NULL DEFAULT 0,
  latency_ms            INTEGER,
  resolution            TEXT,
  bitrate_kbps          INTEGER,
  consecutive_successes SMALLINT NOT NULL DEFAULT 0,
  consecutive_failures  SMALLINT NOT NULL DEFAULT 0,
  failure_reason        TEXT,
  active                BOOLEAN NOT NULL DEFAULT TRUE,
  last_checked_at       TIMESTAMPTZ,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_channel_streams_ranked
  ON channel_streams (channel_id, health_score DESC)
  WHERE active = TRUE;

CREATE TABLE IF NOT EXISTS stream_health_logs (
  id                BIGSERIAL PRIMARY KEY,
  stream_id         TEXT NOT NULL REFERENCES channel_streams(id) ON DELETE CASCADE,
  checked_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status            TEXT NOT NULL,
  http_status       SMALLINT,
  latency_ms        INTEGER NOT NULL DEFAULT 0,
  manifest_valid    BOOLEAN NOT NULL DEFAULT FALSE,
  segment_available BOOLEAN NOT NULL DEFAULT FALSE,
  error_code        TEXT
);

CREATE INDEX IF NOT EXISTS idx_health_logs_stream_time
  ON stream_health_logs (stream_id, checked_at DESC);

-- Distributed worker lock table prevents duplicate scheduled playlist/health jobs
CREATE TABLE IF NOT EXISTS sync_job_locks (
  job_name   TEXT PRIMARY KEY,
  locked_by  TEXT NOT NULL,
  locked_until TIMESTAMPTZ NOT NULL
);

-- ------------------------------------------------------------------------------
-- 2. USER ACCOUNT, FAVORITES & HISTORY (User-isolated; never CDN cached)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT UNIQUE NOT NULL,
  display_name  TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user', -- 'user' | 'admin'
  password_hash TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_favorites (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel_id  TEXT NOT NULL,
  channel_name TEXT,
  channel_logo TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, channel_id)
);

CREATE INDEX IF NOT EXISTS idx_user_favorites_recent
  ON user_favorites (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS watch_history (
  user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel_id       TEXT NOT NULL,
  channel_name     TEXT NOT NULL,
  channel_logo     TEXT,
  watched_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, channel_id)
);

CREATE INDEX IF NOT EXISTS idx_watch_history_recent
  ON watch_history (user_id, watched_at DESC);
