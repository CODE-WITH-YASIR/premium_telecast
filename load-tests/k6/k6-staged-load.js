import http from "k6/http";
import { check, group, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

/**
 * NIYAN Live Stream — Production Staged Load Test (Grafana k6)
 *
 * Profiles (--env PROFILE=100|500|1000|5000|10000):
 * - 100   : Smoke / Baseline verification (single node or staging)
 * - 500   : Moderate concurrency spike
 * - 1000  : Single-tier target load (1,000 simultaneous active users)
 * - 5000  : Distributed cluster test (MUST run from Grafana Cloud k6 or multi-runner)
 * - 10000 : Full enterprise target load (MUST run distributed; do not execute 10k VUs from one laptop)
 *
 * SAFETY:
 * - Zero unauthorized traffic is sent to external third-party IPTV origin URLs.
 * - Optional controlled mock HLS endpoint can be passed via MOCK_HLS_URL env var.
 */

const BASE_URL = (__ENV.BASE_URL || "https://premium-telecast.vercel.app").replace(/\/$/, "");
const PROFILE = Number(__ENV.PROFILE || "100");
const MOCK_HLS_URL = __ENV.MOCK_HLS_URL || "";

const PROFILES = {
  100: [
    { duration: "20s", target: 25 },
    { duration: "40s", target: 100 },
    { duration: "60s", target: 100 },
    { duration: "20s", target: 0 },
  ],
  500: [
    { duration: "30s", target: 100 },
    { duration: "60s", target: 500 },
    { duration: "90s", target: 500 },
    { duration: "30s", target: 0 },
  ],
  1000: [
    { duration: "30s", target: 250 },
    { duration: "60s", target: 1000 },
    { duration: "120s", target: 1000 },
    { duration: "30s", target: 0 },
  ],
  5000: [
    { duration: "1m", target: 1000 },
    { duration: "2m", target: 5000 },
    { duration: "3m", target: 5000 },
    { duration: "1m", target: 0 },
  ],
  10000: [
    { duration: "2m", target: 2000 },
    { duration: "3m", target: 10000 },
    { duration: "5m", target: 10000 },
    { duration: "2m", target: 0 },
  ],
};

const apiLatency = new Trend("niyan_api_duration_ms", true);
const errorRate = new Rate("niyan_error_rate");

export const options = {
  stages: PROFILES[PROFILE] || PROFILES[100],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{kind:api}": ["p(95)<500"],
    niyan_error_rate: ["rate<0.01"],
  },
  discardResponseBodies: true,
};

const TAMIL_SAMPLE_IDS = ["tam_chithiram", "tam_suntv_in", "tam_ktv_in"];
const ENGLISH_SAMPLE_IDS = ["eng_3hd_th", "eng_cartoon_network", "eng_classic_cinema"];

export default function () {
  const vuOffset = __VU % 10;

  group("1_homepage_and_health", () => {
    const homeRes = http.get(`${BASE_URL}/`, { tags: { kind: "page" } });
    const okHome = check(homeRes, { "home status 200": (r) => r.status === 200 });
    errorRate.add(!okHome);

    const healthRes = http.get(`${BASE_URL}/api/health`, { tags: { kind: "api" } });
    apiLatency.add(healthRes.timings.duration);
    check(healthRes, { "health 200": (r) => r.status === 200 });
  });

  sleep(0.5);

  group("2_tamil_tv_flow", () => {
    const pageRes = http.get(`${BASE_URL}/tamil`, { tags: { kind: "page" } });
    check(pageRes, { "tamil page 200": (r) => r.status === 200 });

    const apiRes = http.get(`${BASE_URL}/api/tamil/channels?fields=summary`, {
      tags: { kind: "api" },
    });
    apiLatency.add(apiRes.timings.duration);
    const ok = check(apiRes, {
      "tamil api 200": (r) => r.status === 200,
    });
    errorRate.add(!ok);

    if (vuOffset < 3) {
      const id = TAMIL_SAMPLE_IDS[vuOffset % TAMIL_SAMPLE_IDS.length];
      const detailRes = http.get(`${BASE_URL}/api/tamil/channels/${id}`, {
        tags: { kind: "api" },
      });
      apiLatency.add(detailRes.timings.duration);
      check(detailRes, { "tamil detail non-5xx": (r) => r.status < 500 });
    }
  });

  sleep(0.6);

  group("3_english_tv_flow", () => {
    const pageRes = http.get(`${BASE_URL}/english`, { tags: { kind: "page" } });
    check(pageRes, { "english page 200": (r) => r.status === 200 });

    const apiRes = http.get(`${BASE_URL}/api/english/channels?fields=summary`, {
      tags: { kind: "api" },
    });
    apiLatency.add(apiRes.timings.duration);
    const ok = check(apiRes, { "english api 200": (r) => r.status === 200 });
    errorRate.add(!ok);

    if (vuOffset % 2 === 0) {
      const cat = vuOffset === 0 ? "kids-all" : "Movies";
      const catRes = http.get(
        `${BASE_URL}/api/english/channels?fields=summary&category=${cat}`,
        { tags: { kind: "api" } }
      );
      apiLatency.add(catRes.timings.duration);
      check(catRes, { "english category filter 200": (r) => r.status === 200 });
    }
  });

  sleep(0.5);

  group("4_search_paginated_epg_and_session", () => {
    const searchRes = http.get(
      `${BASE_URL}/api/channels?q=news&limit=48&prioritizeHttps=1&fields=summary`,
      { tags: { kind: "api" } }
    );
    apiLatency.add(searchRes.timings.duration);
    const okSearch = check(searchRes, { "search channels 200": (r) => r.status === 200 });
    errorRate.add(!okSearch);

    const epgRes = http.get(`${BASE_URL}/api/epg?ids=SunTV.in,CNN.us`, {
      tags: { kind: "api" },
    });
    apiLatency.add(epgRes.timings.duration);
    check(epgRes, { "epg status 200": (r) => r.status === 200 });

    if (vuOffset === 1) {
      // Simulate lightweight viewer login + session validation (stateless HMAC)
      const authRes = http.post(
        `${BASE_URL}/api/auth/session`,
        JSON.stringify({ email: `viewer${__VU}@example.com`, name: `Viewer ${__VU}` }),
        {
          headers: { "Content-Type": "application/json" },
          tags: { kind: "api" },
        }
      );
      apiLatency.add(authRes.timings.duration);
      check(authRes, { "viewer session 200": (r) => r.status === 200 });
    }
  });

  if (MOCK_HLS_URL) {
    group("5_controlled_mock_hls_player_simulation", () => {
      const manifestRes = http.get(MOCK_HLS_URL, { tags: { kind: "stream" } });
      check(manifestRes, { "mock m3u8 200": (r) => r.status === 200 });
    });
  }

  sleep(1.0);
}
