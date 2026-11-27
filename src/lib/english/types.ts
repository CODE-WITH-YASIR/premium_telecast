import type { HealthStatus, FailureReason } from "@/lib/tamil/types";

export type EnglishCategory =
  | "Entertainment"
  | "Movies"
  | "Kids"
  | "Animation"
  | "News"
  | "Sports"
  | "Music"
  | "Documentary"
  | "Family"
  | "Comedy"
  | "Lifestyle"
  | "General"
  | "Other";

export interface EnglishStream {
  id: string;
  channel_id: string;
  stream_url: string;
  source: string;
  protocol: "https" | "http";
  active: boolean;
  health_status: HealthStatus;
  health_score: number;
  last_checked_at: number | null;
  last_success_at: number | null;
  consecutive_failures: number;
  consecutive_successes: number;
  latency_ms: number | null;
  http_status: number | null;
  content_type: string | null;
  failure_reason: FailureReason | null;
  resolution: string | null;
  bitrate: number | null;
  created_at: number;
  updated_at: number;
}

export interface EnglishChannel {
  id: string;
  source_channel_id: string;
  tvg_id: string | null;
  name: string;
  normalized_name: string;
  logo_url: string | null;
  group_title: string | null;
  language: string;
  country: string | null;
  category: EnglishCategory;
  source_url: string;
  active: boolean;
  verified: boolean;
  featured?: boolean;
  health_status: HealthStatus;
  health_score: number;
  last_checked_at: number | null;
  last_success_at: number | null;
  consecutive_failures: number;
  consecutive_successes: number;
  latency_ms: number | null;
  stream_type: "hls" | "mp4" | "dash" | "unknown";
  resolution: string | null;
  bitrate: number | null;
  failure_reason: FailureReason | null;
  created_at: number;
  updated_at: number;
  primary_stream_id?: string;
  streams?: EnglishStream[];
}

export interface EnglishSyncStats {
  total_source_channels: number;
  unique_channels: number;
  duplicate_channels: number;
  verified_channels: number;
  degraded_channels: number;
  offline_channels: number;
  skipped_channels: number;
  total_streams: number;
  verified_streams: number;
  last_sync_at: number | null;
  last_health_scan_at: number | null;
  sync_duration_ms: number;
  health_scan_duration_ms: number;
  average_latency_ms: number;
  p95_latency_ms: number;
  availability_rate: number;
  is_syncing: boolean;
  is_scanning: boolean;
  last_sync_status: "success" | "failed" | "partial" | "idle";
  last_sync_error: string | null;
}
