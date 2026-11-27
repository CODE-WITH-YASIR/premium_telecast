import fs from "node:fs";
import path from "node:path";
import type { EnglishChannel, EnglishStream, EnglishSyncStats } from "./types";

interface EnglishStorageData {
  version: number;
  channels: EnglishChannel[];
  streams: EnglishStream[];
  stats: EnglishSyncStats;
  lastPersistedAt: number;
}

const DEFAULT_STATS: EnglishSyncStats = {
  total_source_channels: 0,
  unique_channels: 0,
  duplicate_channels: 0,
  verified_channels: 0,
  degraded_channels: 0,
  offline_channels: 0,
  skipped_channels: 0,
  total_streams: 0,
  verified_streams: 0,
  last_sync_at: null,
  last_health_scan_at: null,
  sync_duration_ms: 0,
  health_scan_duration_ms: 0,
  average_latency_ms: 0,
  p95_latency_ms: 0,
  availability_rate: 0,
  is_syncing: false,
  is_scanning: false,
  last_sync_status: "idle",
  last_sync_error: null,
};

const globalForEnglishStore = globalThis as unknown as {
  __englishStorageData?: EnglishStorageData;
};

function getStorageFilePath(): string {
  return path.join(process.cwd(), "data", "english-health-store.json");
}

function readFromDisk(): EnglishStorageData | null {
  try {
    const filePath = getStorageFilePath();
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, "utf-8");
      const parsed = JSON.parse(raw) as EnglishStorageData;
      if (parsed && Array.isArray(parsed.channels)) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn("[English Store] Could not read disk store:", err);
  }
  return null;
}

function loadInitialData(): EnglishStorageData {
  const diskData = readFromDisk();
  if (diskData) {
    globalForEnglishStore.__englishStorageData = diskData;
    return diskData;
  }
  if (globalForEnglishStore.__englishStorageData) {
    return globalForEnglishStore.__englishStorageData;
  }
  const initial: EnglishStorageData = {
    version: 1,
    channels: [],
    streams: [],
    stats: { ...DEFAULT_STATS },
    lastPersistedAt: Date.now(),
  };
  globalForEnglishStore.__englishStorageData = initial;
  return initial;
}

function persistData(data: EnglishStorageData): void {
  try {
    const filePath = getStorageFilePath();
    data.lastPersistedAt = Date.now();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
  } catch {
    // Read-only serverless filesystem fallback uses in-memory store safely
  }
}

export class EnglishHealthStore {
  private data: EnglishStorageData;

  constructor() {
    this.data = loadInitialData();
  }

  reloadFromDisk(): void {
    const disk = readFromDisk();
    if (disk) {
      this.data = disk;
      globalForEnglishStore.__englishStorageData = disk;
    }
  }

  getAllChannels(verifiedOnly = false): EnglishChannel[] {
    const streamMap = new Map<string, EnglishStream[]>();
    for (const s of this.data.streams) {
      if (!s.active) continue;
      const list = streamMap.get(s.channel_id) || [];
      list.push(s);
      streamMap.set(s.channel_id, list);
    }

    const result = this.data.channels
      .map((ch) => {
        const streams = (streamMap.get(ch.id) || []).sort((a, b) => b.health_score - a.health_score);
        const online = streams.filter((s) => s.health_status === "ONLINE");
        const best = online[0] || streams[0];
        const isPlayable = Boolean(ch.active && online.length > 0);
        return {
          ...ch,
          verified: isPlayable,
          health_score: best?.health_score ?? ch.health_score,
          primary_stream_id: best?.id ?? ch.primary_stream_id,
          source_url: best?.stream_url || ch.source_url,
          streams,
        };
      })
      .filter((ch) => (verifiedOnly ? ch.active && ch.verified : true));

    return result.sort((a, b) => {
      if (Boolean(b.featured) !== Boolean(a.featured)) return b.featured ? 1 : -1;
      if (b.health_score !== a.health_score) return b.health_score - a.health_score;
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    });
  }

  getChannelById(id: string): EnglishChannel | null {
    const ch = this.data.channels.find((c) => c.id === id);
    if (!ch) return null;
    const streams = this.data.streams
      .filter((s) => s.channel_id === id && s.active)
      .sort((a, b) => b.health_score - a.health_score);
    const best = streams.find((s) => s.health_status === "ONLINE") || streams[0];
    return {
      ...ch,
      primary_stream_id: best?.id ?? ch.primary_stream_id,
      source_url: best?.stream_url || ch.source_url,
      streams,
    };
  }

  getSyncStats(): EnglishSyncStats {
    return { ...this.data.stats };
  }

  toggleChannelActive(id: string, active: boolean): boolean {
    const ch = this.data.channels.find((c) => c.id === id);
    if (!ch) return false;
    ch.active = active;
    ch.updated_at = Date.now();
    persistData(this.data);
    return true;
  }

  toggleChannelFeatured(id: string, featured: boolean): boolean {
    const ch = this.data.channels.find((c) => c.id === id);
    if (!ch) return false;
    ch.featured = featured;
    ch.updated_at = Date.now();
    persistData(this.data);
    return true;
  }
}

export const englishStore = new EnglishHealthStore();
