import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

/**
 * NIYAN Live Stream — Real Local Node.js Concurrency Benchmark Harness
 *
 * Uses per-stage HTTP connections against a local `next start` production server
 * to measure ACTUAL local server behavior:
 *   - Exact response latency percentiles (avg, p50, p95, p99, max)
 *   - Request throughput (req/s) and HTTP error rate
 *   - Server RSS / V8 Heap usage before, during, and after load
 *   - Rate limiter (HTTP 429) enforcement verification
 *
 * Note: Single-workstation concurrency validates local Node runtime limits, NOT distributed
 * cloud CDN/autoscaling capacity. Distributed 5k / 10k VU validation must run via
 * load-tests/k6/k6-staged-load.js on Grafana Cloud k6.
 */

const TARGET = process.env.BENCH_BASE_URL || "http://127.0.0.1:3099";
const OUTPUT_FILE = path.join(process.cwd(), "data", "load-benchmark-report.json");

function httpRequest(urlStr, agent, method = "GET", body = null, headers = {}) {
  return new Promise((resolve) => {
    const start = performance.now();
    const u = new URL(urlStr);
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: `${u.pathname}${u.search}`,
        method,
        agent,
        headers: {
          "x-forwarded-for": headers["x-forwarded-for"] || "10.0.0.1",
          ...headers,
        },
        timeout: 15_000,
      },
      (res) => {
        let bytes = 0;
        res.on("data", (chunk) => {
          bytes += chunk.length;
        });
        res.on("end", () => {
          resolve({
            status: res.statusCode || 0,
            durationMs: performance.now() - start,
            bytes,
            ok: (res.statusCode || 500) < 400,
          });
        });
      }
    );
    req.on("timeout", () => {
      req.destroy();
      resolve({ status: 408, durationMs: performance.now() - start, bytes: 0, ok: false });
    });
    req.on("error", () => {
      resolve({ status: 0, durationMs: performance.now() - start, bytes: 0, ok: false });
    });
    if (body) req.write(body);
    req.end();
  });
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round(sorted[idx] * 100) / 100;
}

const ENDPOINTS = [
  { name: "home", path: "/", weight: 15 },
  { name: "tamil_summary", path: "/api/tamil/channels?fields=summary", weight: 20 },
  { name: "english_summary", path: "/api/english/channels?fields=summary", weight: 20 },
  { name: "channels_top450", path: "/api/channels?limit=450&prioritizeHttps=1&fields=summary", weight: 15 },
  { name: "search_news", path: "/api/channels?q=news&limit=48&fields=summary", weight: 10 },
  { name: "tamil_detail", path: "/api/tamil/channels/tam_chithiram", weight: 10 },
  { name: "epg_lookup", path: "/api/epg?ids=SunTV.in", weight: 5 },
  { name: "health", path: "/api/health", weight: 5 },
];

function pickEndpoint(seq) {
  const roll = seq % 100;
  let acc = 0;
  for (const ep of ENDPOINTS) {
    acc += ep.weight;
    if (roll < acc) return ep;
  }
  return ENDPOINTS[0];
}

async function fetchHealthSnapshot() {
  return new Promise((resolve) => {
    http
      .get(`${TARGET}/api/health`, (r) => {
        let data = "";
        r.on("data", (c) => (data += c));
        r.on("end", () => {
          try {
            resolve(JSON.parse(data));
          } catch {
            resolve(null);
          }
        });
      })
      .on("error", () => resolve(null));
  });
}

async function runStage({ name, concurrency, totalRequests }) {
  // Fresh agent with bounded socket reuse avoids stale keep-alive socket ECONNRESET across stages
  const stageAgent = new http.Agent({
    keepAlive: true,
    keepAliveMsecs: 1000,
    maxSockets: Math.min(concurrency, 512),
  });

  const durations = [];
  const statuses = {};
  let totalBytes = 0;
  let completed = 0;
  let idx = 0;

  const t0 = performance.now();

  async function worker(workerId) {
    const simIp = `198.51.${Math.floor(workerId / 250) % 250}.${(workerId % 250) + 1}`;
    while (idx < totalRequests) {
      const seq = idx++;
      const ep = pickEndpoint(seq);
      const r = await httpRequest(`${TARGET}${ep.path}`, stageAgent, "GET", null, {
        "x-forwarded-for": simIp,
      });
      durations.push(r.durationMs);
      statuses[r.status] = (statuses[r.status] || 0) + 1;
      totalBytes += r.bytes;
      completed++;
    }
  }

  await Promise.all(Array.from({ length: concurrency }, (_, i) => worker(i)));
  stageAgent.destroy();

  const elapsedSec = (performance.now() - t0) / 1000;
  durations.sort((a, b) => a - b);

  const serverErrors = Object.entries(statuses)
    .filter(([code]) => Number(code) >= 500 || Number(code) === 0 || Number(code) === 408)
    .reduce((sum, [, cnt]) => sum + cnt, 0);

  return {
    stage: name,
    concurrency,
    totalRequests: completed,
    elapsedSeconds: Math.round(elapsedSec * 100) / 100,
    rps: Math.round((completed / Math.max(0.01, elapsedSec)) * 10) / 10,
    totalMBTransferred: Math.round((totalBytes / 1024 / 1024) * 100) / 100,
    statuses,
    errorRatePercent: Math.round((serverErrors / Math.max(1, completed)) * 10000) / 100,
    latencyMs: {
      min: Math.round((durations[0] || 0) * 100) / 100,
      avg:
        Math.round(
          (durations.reduce((a, b) => a + b, 0) / Math.max(1, durations.length)) * 100
        ) / 100,
      p50: percentile(durations, 50),
      p95: percentile(durations, 95),
      p99: percentile(durations, 99),
      max: Math.round((durations[durations.length - 1] || 0) * 100) / 100,
    },
  };
}

async function runSingleIpRateLimitCheck() {
  const rlAgent = new http.Agent({ keepAlive: true, maxSockets: 10 });
  const statuses = {};
  for (let i = 0; i < 300; i++) {
    const r = await httpRequest(
      `${TARGET}/api/english/channels?fields=summary`,
      rlAgent,
      "GET",
      null,
      { "x-forwarded-for": "203.0.113.99" }
    );
    statuses[r.status] = (statuses[r.status] || 0) + 1;
  }
  rlAgent.destroy();
  return statuses;
}

async function main() {
  console.log("=== NIYAN LIVE STREAM — LOCAL PRODUCTION CONCURRENCY BENCHMARK ===");
  console.log(`Target: ${TARGET}`);
  console.log(`Host CPU: ${os.cpus()[0]?.model || "unknown"} (${os.cpus().length} cores)`);

  const warmAgent = new http.Agent({ keepAlive: false });
  for (const ep of ENDPOINTS) {
    await httpRequest(`${TARGET}${ep.path}`, warmAgent, "GET", null, { "x-forwarded-for": "127.0.0.1" });
  }
  warmAgent.destroy();

  const healthBefore = await fetchHealthSnapshot();
  console.log("Health before load:", JSON.stringify(healthBefore?.memory));

  const stages = [
    await runStage({ name: "stage_100_concurrent", concurrency: 100, totalRequests: 1500 }),
    await runStage({ name: "stage_500_concurrent", concurrency: 500, totalRequests: 3000 }),
    await runStage({ name: "stage_1000_concurrent", concurrency: 1000, totalRequests: 4000 }),
  ];

  const rateLimitVerification = await runSingleIpRateLimitCheck();
  const healthAfter = await fetchHealthSnapshot();

  const report = {
    generatedAt: new Date().toISOString(),
    environment: {
      nodeVersion: process.version,
      cpuModel: os.cpus()[0]?.model || "unknown",
      cpuCores: os.cpus().length,
      totalSystemMemoryGB: Math.round((os.totalmem() / 1024 / 1024 / 1024) * 10) / 10,
      target: TARGET,
      scopeNote:
        "Local single-machine Node production benchmark up to 1,000 concurrent simulated clients. Distributed 5,000 / 10,000 VU validation must run via load-tests/k6/k6-staged-load.js on Grafana Cloud k6.",
    },
    healthBefore,
    healthAfter,
    stages,
    rateLimitVerification,
  };

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(report, null, 2), "utf8");
  console.log("\n=== BENCHMARK RESULTS SUMMARY ===");
  for (const s of stages) {
    console.log(
      `${s.stage}: conc=${s.concurrency}, rps=${s.rps}, p95=${s.latencyMs.p95}ms, p99=${s.latencyMs.p99}ms, err=${s.errorRatePercent}%, statuses=${JSON.stringify(s.statuses)}`
    );
  }
  console.log("Single-IP 300-req rate limit enforcement (limit 240/min):", JSON.stringify(rateLimitVerification));
  console.log("Server Memory After:", JSON.stringify(healthAfter?.memory));
  console.log(`Report written to ${OUTPUT_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
