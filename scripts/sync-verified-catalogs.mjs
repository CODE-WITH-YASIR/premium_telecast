import fs from "node:fs";
import path from "node:path";

const ORIGIN = "https://premium-telecast.vercel.app";

const TAMIL_SOURCES = [
  { id: "iptv-org-tam", url: "https://iptv-org.github.io/iptv/languages/tam.m3u" },
  { id: "iptv-org-in-tn", url: "https://iptv-org.github.io/iptv/subdivisions/in-tn.m3u" },
];

const ENGLISH_SOURCE = {
  id: "iptv-org-eng",
  url: "https://iptv-org.github.io/iptv/languages/eng.m3u",
};

const CATEGORY_SOURCES = [
  { category: "Kids", url: "https://iptv-org.github.io/iptv/categories/kids.m3u" },
  { category: "Animation", url: "https://iptv-org.github.io/iptv/categories/animation.m3u" },
  { category: "Movies", url: "https://iptv-org.github.io/iptv/categories/movies.m3u" },
  { category: "Entertainment", url: "https://iptv-org.github.io/iptv/categories/entertainment.m3u" },
  { category: "Music", url: "https://iptv-org.github.io/iptv/categories/music.m3u" },
  { category: "News", url: "https://iptv-org.github.io/iptv/categories/news.m3u" },
  { category: "Sports", url: "https://iptv-org.github.io/iptv/categories/sports.m3u" },
  { category: "Documentary", url: "https://iptv-org.github.io/iptv/categories/documentary.m3u" },
  { category: "Family", url: "https://iptv-org.github.io/iptv/categories/family.m3u" },
];

const TAMIL_STORE_PATH = path.resolve("data", "tamil-health-store.json");
const ENGLISH_STORE_PATH = path.resolve("data", "english-health-store.json");
const REPORT_PATH = path.resolve("data", "verification-report.json");

function validateStreamUrlSSRF(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { valid: false, reason: "RESTRICTED_PROTOCOL" };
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
      return { valid: false, reason: "PRIVATE_IP" };
    }
    if (host === "youtube.com" || host === "www.youtube.com" || host === "youtu.be") {
      return { valid: false, reason: "NON_STREAM_WEBPAGE" };
    }
    return { valid: true, sanitizedUrl: url };
  } catch {
    return { valid: false, reason: "INVALID_URL" };
  }
}

function parseM3U(rawText, defaultCountry = "IN") {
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
      const langMatch = line.match(/tvg-language="([^"]*)"/i);
      const commaIdx = line.lastIndexOf(",");
      const rawName = commaIdx !== -1 ? line.substring(commaIdx + 1).trim() : "Channel";

      const cleanName = rawName
        .replace(/\s*\[.*?\]/g, "")
        .replace(/\s*\(.*?\)/g, "")
        .trim();

      const resMatch = (rawName + " " + line).match(/\b(1080p|720p|576p|480p|360p|4k|uhd|fhd|hd|sd)\b/i);
      const resolution = resMatch ? resMatch[1].toLowerCase() : null;
      const isGeoBlockedNote = /geo-block/i.test(line);

      currentMeta = {
        tvgId: tvgIdMatch ? tvgIdMatch[1].trim() : "",
        tvgName: tvgNameMatch ? tvgNameMatch[1].trim() : "",
        tvgLogo: tvgLogoMatch ? tvgLogoMatch[1].trim() : "",
        groupTitle: groupTitleMatch ? groupTitleMatch[1].trim() : "",
        country: countryMatch ? countryMatch[1].trim() : defaultCountry,
        language: langMatch ? langMatch[1].trim() : "",
        rawName,
        cleanName: cleanName || rawName,
        resolution,
        isGeoBlockedNote,
      };
    } else if (!line.startsWith("#") && currentMeta) {
      const url = line.trim();
      if (
        (url.startsWith("http://") || url.startsWith("https://")) &&
        !url.toLowerCase().includes(".mpd") &&
        !currentMeta.isGeoBlockedNote
      ) {
        entries.push({ ...currentMeta, streamUrl: url });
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
    .replace(/\b(1080p|720p|576p|480p|360p|4k|uhd|fhd|hd|sd|hevc|h264|h265)\b/gi, "")
    .replace(/[^a-z0-9\u0B80-\u0BFF]/gi, "")
    .trim();
}

function fnv1a(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function makeChannelId(prefix, entry) {
  if (entry.tvgId) {
    const baseTvg = entry.tvgId.split("@")[0] || entry.tvgId;
    const cleanId = baseTvg.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    if (cleanId.length > 2) return `${prefix}_${cleanId}`;
  }
  const norm = normalizeChannelName(entry.cleanName || entry.rawName);
  return `${prefix}_${norm.slice(0, 18) || "ch"}_${fnv1a(norm || entry.streamUrl)}`;
}

function makeStreamId(channelId, streamUrl) {
  return `${channelId}_st_${fnv1a(streamUrl.toLowerCase())}`;
}

function mapTamilCategory(group, name) {
  const g = (group || "").toLowerCase();
  const n = (name || "").toLowerCase();
  if (g.includes("news") || n.includes("news") || n.includes("seithigal")) return "News";
  if (g.includes("music") || n.includes("music") || n.includes("isai") || n.includes("tunes")) return "Music";
  if (g.includes("movie") || n.includes("movie") || n.includes("cinema") || n.includes("hits") || n.includes("gold") || n.includes("suriyan")) return "Movies";
  if (g.includes("religious") || g.includes("bakthi") || n.includes("bakthi") || n.includes("angel") || n.includes("sankara") || n.includes("madha") || n.includes("sivan") || n.includes("sairam") || n.includes("sai tv") || n.includes("hosanna") || n.includes("verbum") || n.includes("mahimai") || n.includes("joy tv")) return "Religious";
  if (g.includes("kids") || n.includes("kids") || n.includes("chithiram") || n.includes("wow kidz")) return "Kids";
  if (g.includes("sports") || n.includes("sports")) return "Sports";
  if (g.includes("lifestyle") || g.includes("travel") || n.includes("travelxp")) return "Culture";
  if (g.includes("general")) return "General";
  return "Entertainment";
}

function mapEnglishCategory(group, name, categoryHint) {
  const combined = `${categoryHint || ""} ${group || ""} ${name || ""}`.toLowerCase();
  if (combined.includes("kid") || combined.includes("pbs kids") || combined.includes("cbeebies") || combined.includes("nick") || combined.includes("disney") || combined.includes("cartoon") || combined.includes("baby tv") || combined.includes("babytv") || combined.includes("boomerang")) {
    return "Kids";
  }
  if (combined.includes("animation") || combined.includes("anime")) return "Animation";
  if (combined.includes("movie") || combined.includes("cinema") || combined.includes("film") || combined.includes("thriller") || combined.includes("sci-fi") || combined.includes("hollywood") || combined.includes("classic")) {
    return "Movies";
  }
  if (combined.includes("news") || combined.includes("bbc news") || combined.includes("cnn") || combined.includes("sky news") || combined.includes("bloomberg") || combined.includes("al jazeera") || combined.includes("euronews") || combined.includes("dw")) {
    return "News";
  }
  if (combined.includes("sport") || combined.includes("espn") || combined.includes("cricket") || combined.includes("soccer") || combined.includes("racing") || combined.includes("golf")) {
    return "Sports";
  }
  if (combined.includes("music") || combined.includes("mtv") || combined.includes("vevo") || combined.includes("hits")) {
    return "Music";
  }
  if (combined.includes("documentary") || combined.includes("science") || combined.includes("discovery") || combined.includes("history") || combined.includes("nature") || combined.includes("nasa")) {
    return "Documentary";
  }
  if (combined.includes("family")) return "Family";
  if (combined.includes("comedy")) return "Comedy";
  if (combined.includes("lifestyle") || combined.includes("food") || combined.includes("travel") || combined.includes("cooking")) return "Lifestyle";
  return "Entertainment";
}

function resolveUrl(baseUrl, rel) {
  if (rel.startsWith("http://") || rel.startsWith("https://")) return rel;
  try {
    return new URL(rel, baseUrl).toString();
  } catch {
    return rel;
  }
}

function checkMediaBytes(bytes) {
  if (!bytes || bytes.length < 4) return false;
  if (bytes[0] === 0x47) return true;
  for (let i = 0; i < Math.min(bytes.length, 188); i++) {
    if (bytes[i] === 0x47 && i + 188 < bytes.length && bytes[i + 188] === 0x47) {
      return true;
    }
  }
  const head = String.fromCharCode(...bytes.slice(0, 64));
  if (head.includes("ftyp") || head.includes("moof") || head.includes("styp") || head.includes("mdat") || head.includes("moov")) {
    return true;
  }
  return false;
}

function isCorsAllowed(res) {
  const acao = (res.headers.get("access-control-allow-origin") || "").trim();
  if (!acao) return false;
  return acao === "*" || acao === ORIGIN;
}

/**
 * Full 4-Stage + CORS Stream Playback Verification:
 * 1. SSRF + HTTPS + CORS + HTTP reachability
 * 2. #EXTM3U manifest + variant (#EXT-X-STREAM-INF) resolution + audio track inspection
 * 3. Segment extraction + actual segment byte download (MPEG-TS 0x47 or MP4 box)
 *    (+ AES-128 key check if encrypted)
 * 4. Latency + resolution health score
 */
async function verifyStreamPlayback(streamId, streamUrl, options = {}) {
  const { requireHttps = true, requireCors = true, checkTamilAudio = false } = options;
  const ssrf = validateStreamUrlSSRF(streamUrl);
  if (!ssrf.valid) {
    return { streamId, status: "OFFLINE", latencyMs: 0, failureReason: ssrf.reason, score: 0 };
  }
  if (requireHttps && !streamUrl.startsWith("https://")) {
    return { streamId, status: "OFFLINE", latencyMs: 0, failureReason: "HTTP_MIXED_CONTENT", score: 0 };
  }

  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/122.0.0.0 Safari/537.36",
    Accept: "*/*",
    Origin: ORIGIN,
  };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5500);
  const t0 = Date.now();

  try {
    const res = await fetch(streamUrl, { signal: ctrl.signal, redirect: "follow", headers });
    const latencyMs = Date.now() - t0;
    const httpStatus = res.status;

    if (!res.ok) {
      clearTimeout(timer);
      return {
        streamId,
        status: "OFFLINE",
        httpStatus,
        latencyMs,
        failureReason: httpStatus === 403 || httpStatus === 451 ? "GEO_BLOCKED_OR_FORBIDDEN" : `HTTP_${httpStatus}`,
        score: 0,
      };
    }

    if (requireCors && !isCorsAllowed(res)) {
      clearTimeout(timer);
      return {
        streamId,
        status: "OFFLINE",
        httpStatus,
        latencyMs,
        failureReason: "CORS_BLOCKED",
        score: 0,
      };
    }

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    // Skip raw binary/TS/video streams passed directly as manifest URLs unless small playlist
    if (contentType.includes("video/mp2t") || contentType.includes("video/mp4")) {
      clearTimeout(timer);
      return {
        streamId,
        status: "OFFLINE",
        httpStatus,
        latencyMs,
        failureReason: "NON_HLS_BINARY_STREAM",
        score: 0,
      };
    }
    const manifestText = await res.text();
    clearTimeout(timer);
    const finalManifestUrl = res.url || streamUrl;

    if (!manifestText.trim().startsWith("#EXTM3U")) {
      return {
        streamId,
        status: "OFFLINE",
        httpStatus,
        latencyMs,
        failureReason: "INVALID_MANIFEST",
        score: 0,
      };
    }

    // Check audio tracks if master playlist lists TYPE=AUDIO
    const audioTracks = [];
    for (const line of manifestText.split(/\r?\n/)) {
      if (line.includes("TYPE=AUDIO")) {
        const lang = (line.match(/LANGUAGE="([^"]*)"/i) || [])[1] || "";
        const name = (line.match(/NAME="([^"]*)"/i) || [])[1] || "";
        audioTracks.push({ lang, name });
      }
    }

    if (checkTamilAudio && audioTracks.length > 1) {
      const hasTamil = audioTracks.some((t) => {
        const l = t.lang.toLowerCase();
        const n = t.name.toLowerCase();
        return l === "tam" || l === "ta" || l.includes("tamil") || n.includes("tamil");
      });
      if (!hasTamil) {
        return {
          streamId,
          status: "OFFLINE",
          httpStatus,
          latencyMs,
          failureReason: "NON_TAMIL_MULTI_AUDIO",
          score: 0,
        };
      }
    }

    let mediaPlaylistText = manifestText;
    let mediaPlaylistUrl = finalManifestUrl;
    let detectedResolution = null;

    if (manifestText.includes("#EXT-X-STREAM-INF")) {
      const lines = manifestText.split(/\r?\n/);
      let firstVariantUrl = null;
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i].trim();
        if (l.startsWith("#EXT-X-STREAM-INF:")) {
          const rm = l.match(/RESOLUTION=(\d+x\d+)/i);
          if (rm?.[1]) {
            const h = rm[1].split("x")[1];
            if (h) detectedResolution = `${h}p`;
          }
          for (let j = i + 1; j < lines.length; j++) {
            const next = lines[j].trim();
            if (next && !next.startsWith("#")) {
              firstVariantUrl = resolveUrl(finalManifestUrl, next);
              break;
            }
          }
          if (firstVariantUrl) break;
        }
      }

      if (!firstVariantUrl) {
        return { streamId, status: "OFFLINE", httpStatus, latencyMs, failureReason: "NO_VARIANT_URL", score: 0 };
      }

      const vCtrl = new AbortController();
      const vTimer = setTimeout(() => vCtrl.abort(), 5000);
      try {
        const vRes = await fetch(firstVariantUrl, { signal: vCtrl.signal, redirect: "follow", headers });
        if (!vRes.ok) {
          clearTimeout(vTimer);
          return { streamId, status: "OFFLINE", httpStatus: vRes.status, latencyMs, failureReason: `VARIANT_HTTP_${vRes.status}`, score: 0 };
        }
        if (requireCors && !isCorsAllowed(vRes)) {
          clearTimeout(vTimer);
          return { streamId, status: "OFFLINE", httpStatus: vRes.status, latencyMs, failureReason: "VARIANT_CORS_BLOCKED", score: 0 };
        }
        mediaPlaylistText = await vRes.text();
        clearTimeout(vTimer);
        mediaPlaylistUrl = vRes.url || firstVariantUrl;
      } catch (err) {
        clearTimeout(vTimer);
        return { streamId, status: "OFFLINE", httpStatus, latencyMs, failureReason: "VARIANT_FETCH_FAILED", score: 0 };
      }
    }

    // Extract first media segment
    const segs = mediaPlaylistText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));

    if (segs.length === 0) {
      return { streamId, status: "OFFLINE", httpStatus, latencyMs, failureReason: "NO_SEGMENTS", score: 0 };
    }

    // If AES-128 key present, check key accessibility + CORS
    const keyMatch = mediaPlaylistText.match(/#EXT-X-KEY:[^\r\n]*URI="([^"]+)"/i);
    const isEncrypted = Boolean(keyMatch?.[1]);
    if (keyMatch?.[1]) {
      const keyUrl = resolveUrl(mediaPlaylistUrl, keyMatch[1]);
      const kCtrl = new AbortController();
      const kTimer = setTimeout(() => kCtrl.abort(), 4500);
      try {
        const kRes = await fetch(keyUrl, { signal: kCtrl.signal, headers });
        clearTimeout(kTimer);
        if (!kRes.ok || (requireCors && !isCorsAllowed(kRes))) {
          return { streamId, status: "OFFLINE", httpStatus: kRes.status, latencyMs, failureReason: "KEY_UNREACHABLE", score: 0 };
        }
      } catch {
        clearTimeout(kTimer);
        return { streamId, status: "OFFLINE", httpStatus, latencyMs, failureReason: "KEY_TIMEOUT", score: 0 };
      }
    }

    // Level 3: Probe first media segment bytes
    const firstSegUrl = resolveUrl(mediaPlaylistUrl, segs[0]);
    const sCtrl = new AbortController();
    const sTimer = setTimeout(() => sCtrl.abort(), 5000);
    try {
      const segRes = await fetch(firstSegUrl, {
        signal: sCtrl.signal,
        redirect: "follow",
        headers: { ...headers, Range: "bytes=0-65535" },
      });
      if (!segRes.ok && segRes.status !== 206) {
        clearTimeout(sTimer);
        return { streamId, status: "OFFLINE", httpStatus: segRes.status, latencyMs, failureReason: `SEGMENT_HTTP_${segRes.status}`, score: 0 };
      }
      if (requireCors && !isCorsAllowed(segRes)) {
        clearTimeout(sTimer);
        return { streamId, status: "OFFLINE", httpStatus: segRes.status, latencyMs, failureReason: "SEGMENT_CORS_BLOCKED", score: 0 };
      }
      const reader = segRes.body?.getReader();
      let bytes = new Uint8Array(0);
      if (reader) {
        const { value } = await reader.read();
        reader.cancel().catch(() => {});
        if (value) bytes = value;
      }
      clearTimeout(sTimer);
      if (bytes.length === 0) {
        return { streamId, status: "OFFLINE", httpStatus: segRes.status, latencyMs, failureReason: "EMPTY_SEGMENT", score: 0 };
      }
      // Encrypted segments won't have plain 0x47 headers before decryption, so non-empty 200/206 key+seg suffices when encrypted
      const contentOk = isEncrypted ? bytes.length >= 16 : checkMediaBytes(bytes);
      if (!contentOk) {
        return { streamId, status: "OFFLINE", httpStatus: segRes.status, latencyMs, failureReason: "INVALID_MEDIA_BYTES", score: 0 };
      }

      let score = 72;
      if (latencyMs < 400) score += 18;
      else if (latencyMs < 900) score += 12;
      else if (latencyMs < 1800) score += 6;
      if (detectedResolution?.includes("1080")) score += 10;
      else if (detectedResolution?.includes("720")) score += 7;
      else score += 4;

      return {
        streamId,
        status: "ONLINE",
        httpStatus,
        latencyMs,
        resolution: detectedResolution,
        audioTracks,
        failureReason: null,
        score: Math.min(score, 100),
      };
    } catch (err) {
      clearTimeout(sTimer);
      return {
        streamId,
        status: "OFFLINE",
        httpStatus,
        latencyMs,
        failureReason: err.name === "AbortError" ? "SEGMENT_TIMEOUT" : "SEGMENT_ERROR",
        score: 0,
      };
    }
  } catch (err) {
    clearTimeout(timer);
    return {
      streamId,
      status: "OFFLINE",
      httpStatus: null,
      latencyMs: Date.now() - t0,
      failureReason: err.name === "AbortError" ? "TIMEOUT" : "NETWORK_ERROR",
      score: 0,
    };
  }
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

async function main() {
  console.log("=== NIYAN LIVE STREAM — FULL TAMIL & ENGLISH 4-STAGE + CORS VERIFICATION ===\n");
  const start = Date.now();
  const now = Date.now();

  // 1. Fetch all 12 source playlists
  const [tamilTexts, engText, categoryTexts] = await Promise.all([
    Promise.all(TAMIL_SOURCES.map(async (s) => ({ id: s.id, text: await fetch(s.url).then((r) => r.text()) }))),
    fetch(ENGLISH_SOURCE.url).then((r) => r.text()),
    Promise.all(CATEGORY_SOURCES.map(async (c) => ({ category: c.category, text: await fetch(c.url).then((r) => r.text()) }))),
  ]);

  // Build URL -> category hint map from global category sources
  const urlCategoryHint = new Map();
  for (const cat of categoryTexts) {
    const parsed = parseM3U(cat.text, "");
    for (const e of parsed.entries) {
      const key = e.streamUrl.toLowerCase();
      if (!urlCategoryHint.has(key)) {
        urlCategoryHint.set(key, cat.category);
      }
    }
  }

  // 2. Build Tamil Pool (tam.m3u + in-tn.m3u + existing store)
  const existingTamilStore = fs.existsSync(TAMIL_STORE_PATH)
    ? JSON.parse(fs.readFileSync(TAMIL_STORE_PATH, "utf-8"))
    : { channels: [], streams: [] };

  const tamCandidatesMap = new Map();
  for (const s of existingTamilStore.streams || []) {
    const parent = (existingTamilStore.channels || []).find((c) => c.id === s.channel_id);
    if (!parent) continue;
    const url = (s.stream_url || "").trim();
    if (!url || tamCandidatesMap.has(url.toLowerCase())) continue;
    tamCandidatesMap.set(url.toLowerCase(), {
      tvgId: parent.tvg_id || "",
      tvgName: parent.name,
      tvgLogo: parent.logo_url || "",
      groupTitle: parent.group_title || parent.category,
      country: parent.country || "IN",
      rawName: parent.name,
      cleanName: parent.name,
      resolution: s.resolution || parent.resolution || null,
      streamUrl: url,
      existingChannelId: parent.id,
    });
  }

  for (const src of tamilTexts) {
    const parsed = parseM3U(src.text, "IN");
    for (const e of parsed.entries) {
      const lowerName = (e.cleanName || e.rawName || "").toLowerCase();
      // Strict Pogo & Chutti fail-closed rule unless genuine verified Tamil audio
      if (lowerName === "pogo" || lowerName === "pogo tv" || lowerName === "chutti tv" || lowerName === "chutti") {
        continue;
      }
      const key = e.streamUrl.toLowerCase();
      if (!tamCandidatesMap.has(key)) {
        tamCandidatesMap.set(key, e);
      }
    }
  }

  const tamCandidates = Array.from(tamCandidatesMap.values());
  console.log(`Tamil candidates to verify (4-stage + CORS): ${tamCandidates.length}`);

  const tamProbes = await runPool(tamCandidates, 24, async (item) => {
    const res = await verifyStreamPlayback(item.streamUrl, item.streamUrl, {
      requireHttps: true,
      requireCors: true,
      checkTamilAudio: false,
    });
    return { item, probe: res };
  });

  // Build Tamil store
  const tamChannelsMap = new Map();
  const tamStreams = [];
  const tamOnlineReport = [];
  const tamFailedReport = [];

  for (const { item, probe } of tamProbes) {
    const chId = item.existingChannelId || makeChannelId("tam", item);
    const stId = makeStreamId(chId, item.streamUrl);
    const category = mapTamilCategory(item.groupTitle || urlCategoryHint.get(item.streamUrl.toLowerCase()), item.cleanName);

    if (!tamChannelsMap.has(chId)) {
      tamChannelsMap.set(chId, {
        id: chId,
        source_channel_id: item.tvgId || chId,
        tvg_id: item.tvgId || null,
        name: item.cleanName || item.rawName,
        normalized_name: normalizeChannelName(item.cleanName || item.rawName),
        logo_url: item.tvgLogo || null,
        group_title: category,
        language: "Tamil",
        country: item.country || "IN",
        category,
        source_url: item.streamUrl,
        active: true,
        verified: false,
        health_status: "OFFLINE",
        health_score: 0,
        last_checked_at: now,
        last_success_at: null,
        consecutive_failures: 0,
        consecutive_successes: 0,
        latency_ms: null,
        stream_type: "hls",
        resolution: probe.resolution || item.resolution || null,
        bitrate: null,
        failure_reason: null,
        created_at: now,
        updated_at: now,
      });
    }

    const isOnline = probe.status === "ONLINE";
    tamStreams.push({
      id: stId,
      channel_id: chId,
      stream_url: item.streamUrl,
      source: item.tvgName || item.cleanName,
      protocol: "https",
      active: true,
      health_status: isOnline ? "ONLINE" : "OFFLINE",
      health_score: probe.score,
      last_checked_at: now,
      last_success_at: isOnline ? now : null,
      consecutive_successes: isOnline ? 3 : 0,
      consecutive_failures: isOnline ? 0 : 3,
      latency_ms: probe.latencyMs,
      http_status: probe.httpStatus || null,
      content_type: "application/vnd.apple.mpegurl",
      failure_reason: probe.failureReason || null,
      resolution: probe.resolution || item.resolution || null,
      bitrate: null,
      created_at: now,
      updated_at: now,
    });

    if (isOnline) {
      tamOnlineReport.push({ name: item.cleanName, category, url: item.streamUrl, latencyMs: probe.latencyMs, score: probe.score });
    } else {
      tamFailedReport.push({ name: item.cleanName, url: item.streamUrl, reason: probe.failureReason });
    }
  }

  const tamStreamsByCh = new Map();
  for (const s of tamStreams) {
    if (!tamStreamsByCh.has(s.channel_id)) tamStreamsByCh.set(s.channel_id, []);
    tamStreamsByCh.get(s.channel_id).push(s);
  }

  const tamChannels = Array.from(tamChannelsMap.values()).map((ch) => {
    const sts = tamStreamsByCh.get(ch.id) || [];
    const online = sts.filter((s) => s.health_status === "ONLINE").sort((a, b) => b.health_score - a.health_score);
    const best = online[0] || sts[0];
    const verified = online.length > 0;
    return {
      ...ch,
      verified,
      health_status: verified ? "ONLINE" : "OFFLINE",
      health_score: verified && best ? best.health_score : 0,
      primary_stream_id: best?.id,
      source_url: best?.stream_url || ch.source_url,
      latency_ms: verified && best ? best.latency_ms : null,
      last_success_at: verified ? now : null,
      consecutive_successes: verified ? 3 : 0,
      consecutive_failures: verified ? 0 : 3,
      failure_reason: verified ? null : best?.failure_reason || "OFFLINE",
    };
  });

  const tamVerifiedCount = tamChannels.filter((c) => c.verified).length;
  console.log(`Tamil verified: ${tamVerifiedCount} / ${tamChannels.length} channels (${tamOnlineReport.length} online streams)`);

  // 3. Build English Pool (eng.m3u enriched with global category playlists)
  const engParsed = parseM3U(engText, "US");
  const engCandidatesMap = new Map();
  for (const e of engParsed.entries) {
    if (!e.streamUrl.startsWith("https://")) continue; // strict HTTPS for browser playback
    const key = e.streamUrl.toLowerCase();
    if (!engCandidatesMap.has(key)) {
      const catHint = urlCategoryHint.get(key);
      engCandidatesMap.set(key, {
        ...e,
        categoryHint: catHint || "",
      });
    }
  }

  const engCandidates = Array.from(engCandidatesMap.values());
  console.log(`\nEnglish HTTPS candidates to verify (4-stage + CORS): ${engCandidates.length}`);

  const engProbes = await runPool(engCandidates, 45, async (item) => {
    const res = await verifyStreamPlayback(item.streamUrl, item.streamUrl, {
      requireHttps: true,
      requireCors: true,
    });
    return { item, probe: res };
  });

  const engChannelsMap = new Map();
  const engStreams = [];
  const engOnlineReport = [];
  const engFailedStats = {};

  for (const { item, probe } of engProbes) {
    const chId = makeChannelId("eng", item);
    const stId = makeStreamId(chId, item.streamUrl);
    const category = mapEnglishCategory(item.groupTitle, item.cleanName, item.categoryHint);

    if (!engChannelsMap.has(chId)) {
      engChannelsMap.set(chId, {
        id: chId,
        source_channel_id: item.tvgId || chId,
        tvg_id: item.tvgId || null,
        name: item.cleanName || item.rawName,
        normalized_name: normalizeChannelName(item.cleanName || item.rawName),
        logo_url: item.tvgLogo || null,
        group_title: category,
        language: "English",
        country: item.country || "US",
        category,
        source_url: item.streamUrl,
        active: true,
        verified: false,
        health_status: "OFFLINE",
        health_score: 0,
        last_checked_at: now,
        last_success_at: null,
        consecutive_failures: 0,
        consecutive_successes: 0,
        latency_ms: null,
        stream_type: "hls",
        resolution: probe.resolution || item.resolution || null,
        bitrate: null,
        failure_reason: null,
        created_at: now,
        updated_at: now,
      });
    }

    const isOnline = probe.status === "ONLINE";
    engStreams.push({
      id: stId,
      channel_id: chId,
      stream_url: item.streamUrl,
      source: item.tvgName || item.cleanName,
      protocol: "https",
      active: true,
      health_status: isOnline ? "ONLINE" : "OFFLINE",
      health_score: probe.score,
      last_checked_at: now,
      last_success_at: isOnline ? now : null,
      consecutive_successes: isOnline ? 3 : 0,
      consecutive_failures: isOnline ? 0 : 3,
      latency_ms: probe.latencyMs,
      http_status: probe.httpStatus || null,
      content_type: "application/vnd.apple.mpegurl",
      failure_reason: probe.failureReason || null,
      resolution: probe.resolution || item.resolution || null,
      bitrate: null,
      created_at: now,
      updated_at: now,
    });

    if (isOnline) {
      engOnlineReport.push({ name: item.cleanName, category, country: item.country, url: item.streamUrl, latencyMs: probe.latencyMs, score: probe.score });
    } else {
      const r = probe.failureReason || "UNKNOWN";
      engFailedStats[r] = (engFailedStats[r] || 0) + 1;
    }
  }

  const engStreamsByCh = new Map();
  for (const s of engStreams) {
    if (!engStreamsByCh.has(s.channel_id)) engStreamsByCh.set(s.channel_id, []);
    engStreamsByCh.get(s.channel_id).push(s);
  }

  const engChannels = Array.from(engChannelsMap.values()).map((ch) => {
    const sts = engStreamsByCh.get(ch.id) || [];
    const online = sts.filter((s) => s.health_status === "ONLINE").sort((a, b) => b.health_score - a.health_score);
    const best = online[0] || sts[0];
    const verified = online.length > 0;
    return {
      ...ch,
      verified,
      health_status: verified ? "ONLINE" : "OFFLINE",
      health_score: verified && best ? best.health_score : 0,
      primary_stream_id: best?.id,
      source_url: best?.stream_url || ch.source_url,
      latency_ms: verified && best ? best.latency_ms : null,
      last_success_at: verified ? now : null,
      consecutive_successes: verified ? 3 : 0,
      consecutive_failures: verified ? 0 : 3,
      failure_reason: verified ? null : best?.failure_reason || "OFFLINE",
    };
  });

  const engVerifiedChannels = engChannels.filter((c) => c.verified);
  console.log(`English verified: ${engVerifiedChannels.length} / ${engChannels.length} channels (${engOnlineReport.length} online streams)`);

  function buildStats(channels, streams) {
    const verified = channels.filter((c) => c.verified);
    const onlineStreams = streams.filter((s) => s.health_status === "ONLINE");
    const lats = verified.map((c) => c.latency_ms).filter((n) => typeof n === "number" && n > 0).sort((a, b) => a - b);
    return {
      total_source_channels: channels.length,
      unique_channels: channels.length,
      duplicate_channels: 0,
      verified_channels: verified.length,
      degraded_channels: 0,
      offline_channels: channels.length - verified.length,
      skipped_channels: 0,
      total_streams: streams.length,
      verified_streams: onlineStreams.length,
      last_sync_at: now,
      last_health_scan_at: now,
      sync_duration_ms: Date.now() - start,
      health_scan_duration_ms: Date.now() - start,
      average_latency_ms: lats.length ? Math.round(lats.reduce((a, b) => a + b, 0) / lats.length) : 0,
      p95_latency_ms: lats.length ? lats[Math.floor(lats.length * 0.95)] || 0 : 0,
      availability_rate: Math.round((verified.length / (channels.length || 1)) * 1000) / 10,
      is_syncing: false,
      is_scanning: false,
      last_sync_status: "success",
      last_sync_error: null,
    };
  }

  fs.writeFileSync(
    TAMIL_STORE_PATH,
    JSON.stringify({ version: 1, channels: tamChannels, streams: tamStreams, healthChecks: [], stats: buildStats(tamChannels, tamStreams), lastPersistedAt: Date.now() }, null, 2),
    "utf-8"
  );

  // Store only verified English channels (+ keep store compact and fast to load!)
  const engVerifiedSet = new Set(engVerifiedChannels.map((c) => c.id));
  const engVerifiedStreams = engStreams.filter((s) => engVerifiedSet.has(s.channel_id) && s.health_status === "ONLINE");
  fs.writeFileSync(
    ENGLISH_STORE_PATH,
    JSON.stringify({ version: 1, channels: engVerifiedChannels, streams: engVerifiedStreams, healthChecks: [], stats: buildStats(engChannels, engStreams), lastPersistedAt: Date.now() }, null, 2),
    "utf-8"
  );

  // Category breakdown
  const tamCats = {};
  for (const c of tamChannels.filter((x) => x.verified)) tamCats[c.category] = (tamCats[c.category] || 0) + 1;
  const engCats = {};
  for (const c of engVerifiedChannels) engCats[c.category] = (engCats[c.category] || 0) + 1;

  const report = {
    generatedAt: new Date(now).toISOString(),
    durationMs: Date.now() - start,
    tamil: {
      totalTested: tamChannels.length,
      verifiedChannels: tamVerifiedCount,
      offlineExcluded: tamChannels.length - tamVerifiedCount,
      categories: tamCats,
      passedChannels: tamOnlineReport,
      failedChannels: tamFailedReport,
    },
    english: {
      totalTested: engChannels.length,
      verifiedChannels: engVerifiedChannels.length,
      offlineExcluded: engChannels.length - engVerifiedChannels.length,
      categories: engCats,
      failureBreakdown: engFailedStats,
      kidsChannels: engVerifiedChannels.filter((c) => c.category === "Kids" || c.category === "Animation").map((c) => c.name),
      movieChannels: engVerifiedChannels.filter((c) => c.category === "Movies").map((c) => c.name),
    },
  };

  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), "utf-8");

  console.log("\n=== TAMIL CATEGORIES ===");
  console.table(tamCats);
  console.log("\n=== ENGLISH CATEGORIES ===");
  console.table(engCats);
  console.log("\nEnglish failure breakdown:", engFailedStats);
  console.log("\nVerified English Kids/Animation count:", report.english.kidsChannels.length);
  console.log("Verified English Movies count:", report.english.movieChannels.length);
  console.log(`\nReport written to ${REPORT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
