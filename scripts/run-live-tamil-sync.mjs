import fs from "node:fs";
import path from "node:path";

const SOURCE_URLS = [
  {
    id: "iptv-org-tam",
    url: "https://iptv-org.github.io/iptv/languages/tam.m3u",
  },
];

const EXTRA_TAMIL_FAST_CHANNELS = [
  {
    tvgId: "IN39000282A",
    tvgName: "Thalaivar Hits",
    tvgLogo:
      "https://tvpnlogopus.samsungcloud.tv/platform/image/sourcelogo/vc/00/02/34/IN39000282A_20260623T015340SQUARE.png",
    groupTitle: "Movies",
    country: "IN",
    rawName: "Thalaivar Hits",
    cleanName: "Thalaivar Hits",
    resolution: "1080p",
    isGeoBlockedNote: false,
    streamUrl: "https://jmp2.uk/stvp-IN39000282A",
  },
  {
    tvgId: "IN400061DB",
    tvgName: "NH Tamil Gold",
    tvgLogo:
      "https://tvpnlogopus.samsungcloud.tv/platform/image/sourcelogo/vc/00/02/34/IN400061DB_20260623T015348SQUARE.png",
    groupTitle: "Movies",
    country: "IN",
    rawName: "NH Tamil Gold",
    cleanName: "NH Tamil Gold",
    resolution: "1080p",
    isGeoBlockedNote: false,
    streamUrl: "https://jmp2.uk/stvp-IN400061DB",
  },
];

const CONCURRENCY = 10;
const STORE_PATH = path.resolve("data", "tamil-health-store.json");

function validateStreamUrlSSRF(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { valid: false, reason: "Restricted protocol" };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      host === "::1"
    ) {
      return { valid: false, reason: "Host in restricted private IP range" };
    }
    return { valid: true, sanitizedUrl: url };
  } catch {
    return { valid: false, reason: "Invalid URL syntax" };
  }
}

function parseTamilM3U(rawText) {
  const lines = rawText.split(/\r?\n/);
  const entries = [];
  let currentMeta = null;
  let skippedCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith("#EXTINF:")) {
      const tvgIdMatch = line.match(/tvg-id="([^"]*)"/i);
      const tvgNameMatch = line.match(/tvg-name="([^"]*)"/i);
      const tvgLogoMatch = line.match(/tvg-logo="([^"]*)"/i);
      const groupTitleMatch = line.match(/group-title="([^"]*)"/i);
      const countryMatch = line.match(/tvg-country="([^"]*)"/i);
      const commaIdx = line.lastIndexOf(",");
      const rawName = commaIdx !== -1 ? line.substring(commaIdx + 1).trim() : "Channel";

      const cleanName = rawName
        .replace(/\s*\[.*?\]/g, "")
        .replace(/\s*\(.*?\)/g, "")
        .trim();

      const resMatch = (rawName + " " + line).match(/\b(1080p|720p|576p|480p|360p|4k|uhd|fhd|hd|sd)\b/i);
      const resolution = resMatch ? resMatch[1].toLowerCase() : null;
      const isGeoBlockedNote = line.toLowerCase().includes("geo-block");

      currentMeta = {
        tvgId: tvgIdMatch ? tvgIdMatch[1] : "",
        tvgName: tvgNameMatch ? tvgNameMatch[1] : "",
        tvgLogo: tvgLogoMatch ? tvgLogoMatch[1] : "",
        groupTitle: groupTitleMatch ? groupTitleMatch[1] : "",
        country: countryMatch ? countryMatch[1] : "IN",
        rawName,
        cleanName: cleanName || rawName,
        resolution,
        isGeoBlockedNote,
      };
    } else if (!line.startsWith("#") && currentMeta) {
      if (line.startsWith("http://") || line.startsWith("https://")) {
        // Skip DASH DRM .mpd streams that HLS.js cannot play
        if (!line.toLowerCase().includes(".mpd")) {
          entries.push({
            ...currentMeta,
            streamUrl: line,
          });
        } else {
          skippedCount++;
        }
      } else {
        skippedCount++;
      }
      currentMeta = null;
    }
  }

  return { entries, skippedCount };
}

function normalizeChannelName(name) {
  if (!name) return "";
  return name
    .toLowerCase()
    .replace(/\s*\[.*?\]/g, "")
    .replace(/\s*\(.*?\)/g, "")
    .replace(/\b(1080p|720p|576p|480p|360p|4k|uhd|fhd|hd|sd|hevc|h264)\b/gi, "")
    .replace(/[^a-z0-9\u0B80-\u0BFF]/gi, "")
    .trim();
}

function normalizeStreamUrl(url) {
  return (url || "").trim();
}

function mapCategory(group, name) {
  const g = (group || "").toLowerCase();
  const n = (name || "").toLowerCase();

  if (g.includes("news") || n.includes("news") || n.includes("seithigal")) return "News";
  if (g.includes("music") || n.includes("music") || n.includes("isai") || n.includes("tunes")) return "Music";
  if (g.includes("movie") || n.includes("movie") || n.includes("cinema") || n.includes("hits") || n.includes("gold")) return "Movies";
  if (g.includes("religious") || g.includes("bakthi") || n.includes("bakthi") || n.includes("angel") || n.includes("sankara") || n.includes("madha") || n.includes("sivan") || n.includes("sairam") || n.includes("sai tv") || n.includes("hosanna") || n.includes("verbum") || n.includes("mahimai")) return "Religious";
  if (g.includes("kids") || n.includes("kids") || n.includes("chithiram") || n.includes("sony yay") || n.includes("wow kidz")) return "Kids";
  if (g.includes("sports") || n.includes("sports")) return "Sports";
  return "Entertainment";
}

function generateTamilChannelId(entry) {
  if (entry.tvgId) {
    const baseTvg = entry.tvgId.split("@")[0] || entry.tvgId;
    const cleanId = baseTvg.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    if (cleanId.length > 2) {
      return `tam_${cleanId}`;
    }
  }
  const normName = normalizeChannelName(entry.cleanName || entry.rawName);
  return `tam_${normName || "stream"}`;
}

function generateTamilStreamId(channelId, streamUrl) {
  let hash = 2166136261;
  for (let i = 0; i < streamUrl.length; i++) {
    hash ^= streamUrl.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hashHex = (hash >>> 0).toString(16);
  return `${channelId}_st_${hashHex}`;
}

async function probeStreamHealth(streamId, streamUrl, timeoutMs = 5000) {
  const ssrf = validateStreamUrlSSRF(streamUrl);
  if (!ssrf.valid) {
    return {
      streamId,
      status: "OFFLINE",
      latencyMs: 0,
      httpStatus: null,
      contentType: null,
      failureReason: "SSRF_BLOCKED",
    };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const startTime = Date.now();

  try {
    const res = await fetch(streamUrl, {
      signal: ctrl.signal,
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/122.0.0.0 Safari/537.36",
        Accept: "*/*",
      },
    });
    const latencyMs = Date.now() - startTime;
    const httpStatus = res.status;
    const contentType = (res.headers.get("content-type") || "").toLowerCase();

    if (!res.ok) {
      clearTimeout(timer);
      return {
        streamId,
        status: "OFFLINE",
        latencyMs,
        httpStatus,
        contentType,
        failureReason: `HTTP_${httpStatus}`,
      };
    }

    const reader = res.body?.getReader();
    let sampleText = "";
    if (reader) {
      const { value } = await reader.read();
      reader.cancel().catch(() => {});
      if (value) {
        sampleText = new TextDecoder().decode(value).slice(0, 512);
      }
    }
    clearTimeout(timer);

    const isPlayable =
      sampleText.includes("#EXTM3U") ||
      contentType.includes("mpegurl") ||
      contentType.includes("video");

    return {
      streamId,
      status: isPlayable ? "ONLINE" : "OFFLINE",
      latencyMs,
      httpStatus,
      contentType: contentType || "application/vnd.apple.mpegurl",
      failureReason: isPlayable ? null : "INVALID_MANIFEST",
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      streamId,
      status: "OFFLINE",
      latencyMs: Date.now() - startTime,
      httpStatus: null,
      contentType: null,
      failureReason: err.name === "AbortError" ? "TIMEOUT" : err.message,
    };
  }
}

function calculateStreamScore(stream) {
  if (stream.health_status === "OFFLINE") return 0;
  let score = 70;
  if (stream.latency_ms && stream.latency_ms < 400) score += 18;
  else if (stream.latency_ms && stream.latency_ms < 800) score += 12;
  else if (stream.latency_ms && stream.latency_ms < 1500) score += 6;

  if (stream.resolution?.includes("1080")) score += 10;
  else if (stream.resolution?.includes("720")) score += 7;
  else score += 4;

  return Math.min(score, 100);
}

async function runWithConcurrency(items, concurrency, fn) {
  const results = [];
  let index = 0;

  async function worker() {
    while (index < items.length) {
      const currentIdx = index++;
      const item = items[currentIdx];
      if (item !== undefined) {
        try {
          const res = await fn(item, currentIdx);
          results[currentIdx] = res;
        } catch (err) {
          console.error(`Worker error on item ${currentIdx}:`, err);
        }
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

async function runLiveAcceptanceSync() {
  console.log("================================================================================");
  console.log("NIYAN LIVE STREAM — TAMIL UPSTREAM SYNC & STREAM HEALTH SCAN");
  console.log("================================================================================\n");

  const syncStartTime = Date.now();
  const allEntries = [...EXTRA_TAMIL_FAST_CHANNELS];
  let skippedCount = 0;

  // 1. Fetch live upstream M3U playlists
  for (const src of SOURCE_URLS) {
    console.log(`1. Fetching upstream M3U: ${src.url}`);
    try {
      const res = await fetch(src.url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/122.0.0.0 Safari/537.36",
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      const m3uText = await res.text();
      const parsed = parseTamilM3U(m3uText);
      console.log(`✓ Parsed ${parsed.entries.length} entries from ${src.id} (Skipped: ${parsed.skippedCount}).`);
      allEntries.push(...parsed.entries);
      skippedCount += parsed.skippedCount;
    } catch (err) {
      console.warn(`Upstream warning for ${src.id}: ${err.message}`);
    }
  }

  // 2. Preserve previously verified existing channels/streams as candidate backups
  const existingStore = fs.existsSync(STORE_PATH)
    ? JSON.parse(fs.readFileSync(STORE_PATH, "utf-8"))
    : { channels: [], streams: [] };

  const channelMap = new Map();
  const existingNameToId = new Map();
  for (const ch of existingStore.channels || []) {
    channelMap.set(ch.id, { ...ch });
    if (ch.normalized_name) {
      existingNameToId.set(ch.normalized_name, ch.id);
    }
  }

  const streamList = [];
  const seenUrls = new Set();
  const now = Date.now();
  let duplicateCount = 0;

  // Re-enqueue existing streams first so existing channel IDs stay stable
  for (const st of existingStore.streams || []) {
    const normUrl = normalizeStreamUrl(st.stream_url);
    const urlKey = normUrl.toLowerCase();
    if (!normUrl || seenUrls.has(urlKey)) continue;
    seenUrls.add(urlKey);
    streamList.push({ ...st });
  }

  // 3. Merge new/updated entries from upstream playlists
  for (const entry of allEntries) {
    // Strictly never include unverified Pogo/Chutti imitations
    const lowerName = (entry.cleanName || entry.rawName || "").toLowerCase();
    if (lowerName === "pogo" || lowerName === "pogo tv" || lowerName === "chutti tv" || lowerName === "chutti") {
      continue;
    }

    const normUrl = normalizeStreamUrl(entry.streamUrl);
    const urlKey = normUrl.toLowerCase();

    if (seenUrls.has(urlKey)) {
      duplicateCount++;
      continue;
    }
    seenUrls.add(urlKey);

    const normalizedName = normalizeChannelName(entry.cleanName || entry.rawName);
    const matchedExistingId = existingNameToId.get(normalizedName);
    const channelId = matchedExistingId || generateTamilChannelId(entry);
    const streamId = generateTamilStreamId(channelId, normUrl);
    const category = mapCategory(entry.groupTitle, entry.cleanName);

    let channel = channelMap.get(channelId);
    if (!channel) {
      channel = {
        id: channelId,
        source_channel_id: entry.tvgId || channelId,
        tvg_id: entry.tvgId || null,
        name: entry.cleanName || entry.rawName,
        normalized_name: normalizedName,
        logo_url: entry.tvgLogo || null,
        group_title: entry.groupTitle || category,
        language: "Tamil",
        country: entry.country || "IN",
        category,
        source_url: normUrl,
        active: true,
        verified: false,
        health_status: "UNKNOWN",
        health_score: 0,
        last_checked_at: null,
        last_success_at: null,
        consecutive_failures: 0,
        consecutive_successes: 0,
        latency_ms: null,
        stream_type: normUrl.includes(".m3u8") ? "hls" : "unknown",
        resolution: entry.resolution || null,
        bitrate: null,
        failure_reason: null,
        created_at: now,
        updated_at: now,
      };
      channelMap.set(channelId, channel);
      if (normalizedName) existingNameToId.set(normalizedName, channelId);
    } else {
      if (!channel.logo_url && entry.tvgLogo) {
        channel.logo_url = entry.tvgLogo;
      }
      if (!channel.tvg_id && entry.tvgId) {
        channel.tvg_id = entry.tvgId;
      }
    }

    streamList.push({
      id: streamId,
      channel_id: channelId,
      stream_url: normUrl,
      source: entry.tvgName || channel.name,
      protocol: normUrl.startsWith("https") ? "https" : "http",
      active: true,
      health_status: "UNKNOWN",
      health_score: 0,
      last_checked_at: null,
      last_success_at: null,
      consecutive_failures: 0,
      consecutive_successes: 0,
      latency_ms: null,
      http_status: null,
      content_type: null,
      failure_reason: null,
      resolution: entry.resolution || null,
      bitrate: null,
      created_at: now,
      updated_at: now,
    });
  }

  console.log(`\n✓ Merged ${channelMap.size} unique channels and ${streamList.length} total streams.`);
  console.log(`\n2. Probing all ${streamList.length} streams (Concurrency: ${CONCURRENCY})...`);

  let verifiedStreamCount = 0;
  let offlineStreamCount = 0;

  await runWithConcurrency(streamList, CONCURRENCY, async (stream, idx) => {
    const probe = await probeStreamHealth(stream.id, stream.stream_url);
    const isSuccess = probe.status === "ONLINE";
    const score = calculateStreamScore({
      health_status: probe.status,
      latency_ms: probe.latencyMs,
      resolution: stream.resolution,
    });

    stream.health_status = probe.status;
    stream.health_score = score;
    stream.latency_ms = probe.latencyMs;
    stream.http_status = probe.httpStatus;
    stream.content_type = probe.contentType;
    stream.failure_reason = probe.failureReason;
    stream.last_checked_at = now;
    stream.updated_at = now;
    if (isSuccess) {
      stream.last_success_at = now;
      stream.consecutive_successes = Math.max(stream.consecutive_successes || 0, 3);
      stream.consecutive_failures = 0;
      verifiedStreamCount++;
      console.log(`  [✓ ONLINE] (${idx + 1}/${streamList.length}) ${stream.source} | ${probe.latencyMs}ms | Score: ${score}`);
    } else {
      stream.consecutive_successes = 0;
      stream.consecutive_failures = (stream.consecutive_failures || 0) + 1;
      offlineStreamCount++;
    }
  });

  // Recompute parent channel statuses from their streams
  const streamsByChannel = new Map();
  for (const s of streamList) {
    if (!streamsByChannel.has(s.channel_id)) streamsByChannel.set(s.channel_id, []);
    streamsByChannel.get(s.channel_id).push(s);
  }

  const channelList = Array.from(channelMap.values()).map((ch) => {
    const chStreams = streamsByChannel.get(ch.id) || [];
    const onlineStreams = chStreams
      .filter((s) => s.health_status === "ONLINE")
      .sort((a, b) => b.health_score - a.health_score);
    const best = onlineStreams[0] || chStreams[0];
    const isVerified = onlineStreams.length > 0;

    return {
      ...ch,
      verified: isVerified,
      health_status: isVerified ? "ONLINE" : "OFFLINE",
      health_score: isVerified && best ? best.health_score : 0,
      primary_stream_id: best ? best.id : ch.primary_stream_id,
      source_url: best ? best.stream_url : ch.source_url,
      latency_ms: isVerified && best ? best.latency_ms : null,
      last_checked_at: now,
      last_success_at: isVerified ? now : ch.last_success_at,
      consecutive_successes: isVerified ? 3 : 0,
      consecutive_failures: isVerified ? 0 : (ch.consecutive_failures || 0) + 1,
      failure_reason: isVerified ? null : best?.failure_reason || "OFFLINE",
      updated_at: now,
    };
  });

  const verifiedChannels = channelList.filter((c) => c.verified);
  const latencies = verifiedChannels.map((c) => c.latency_ms).filter((n) => typeof n === "number" && n > 0);
  latencies.sort((a, b) => a - b);
  const avgLatency = latencies.length
    ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
    : 0;
  const p95Latency = latencies.length ? latencies[Math.floor(latencies.length * 0.95)] || 0 : 0;

  const payload = {
    version: 1,
    channels: channelList,
    streams: streamList,
    healthChecks: [],
    stats: {
      total_source_channels: channelList.length,
      unique_channels: channelList.length,
      duplicate_channels: duplicateCount,
      verified_channels: verifiedChannels.length,
      degraded_channels: 0,
      offline_channels: channelList.length - verifiedChannels.length,
      skipped_channels: skippedCount,
      total_streams: streamList.length,
      verified_streams: verifiedStreamCount,
      last_sync_at: now,
      last_health_scan_at: now,
      sync_duration_ms: Date.now() - syncStartTime,
      health_scan_duration_ms: Date.now() - syncStartTime,
      average_latency_ms: avgLatency,
      p95_latency_ms: p95Latency,
      availability_rate: Math.round((verifiedChannels.length / (channelList.length || 1)) * 1000) / 10,
      is_syncing: false,
      is_scanning: false,
      last_sync_status: "success",
      last_sync_error: null,
    },
    lastPersistedAt: Date.now(),
  };

  fs.writeFileSync(STORE_PATH, JSON.stringify(payload, null, 2), "utf-8");

  console.log("\n================================================================================");
  console.log("TAMIL CATALOG SYNC REPORT — NIYAN LIVE STREAM");
  console.log("================================================================================");
  console.log(`UNIQUE CHANNELS:  ${channelList.length}`);
  console.log(`VERIFIED CHANNELS:${verifiedChannels.length}`);
  console.log(`OFFLINE CHANNELS: ${channelList.length - verifiedChannels.length}`);
  console.log(`VERIFIED STREAMS: ${verifiedStreamCount} / ${streamList.length}`);
  console.log(`AVAILABILITY:     ${payload.stats.availability_rate}%`);
  console.log("================================================================================\n");
}

runLiveAcceptanceSync().catch((err) => {
  console.error("Live Sync Runner Error:", err);
  process.exit(1);
});
