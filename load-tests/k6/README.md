# NIYAN Live Stream — Grafana k6 Distributed Load Testing Guide

This directory contains production load-testing scripts tailored to **NIYAN Live Stream**.

> [!IMPORTANT]
> Never run **5,000 or 10,000 Virtual Users (VUs)** from a single developer laptop or against live third-party IPTV origin streams. Ephemeral client sockets, Wi-Fi NAT tables, and local CPU skew results completely and invalidate any capacity claim. Execute high-concurrency profiles (`5000`, `10000`) from Grafana Cloud k6 or multiple Kubernetes / EC2 load-generator pods, and keep `MOCK_HLS_URL` pointed strictly at a controlled CDN/origin mock.

## Prerequisites

- [Grafana k6](https://k6.io/docs/get-started/installation/) (`k6 version >= 0.49`)
- Target production or staging URL (`BASE_URL`)
- Optional controlled test HLS manifest endpoint (`MOCK_HLS_URL`)

## Staged Load Profiles

| Profile (`PROFILE`) | Peak VUs | Ramp-Up -> Steady -> Ramp-Down | Recommended Runner |
| --- | --- | --- | --- |
| `100` | 100 VUs | 20s -> 100s -> 20s | Single staging runner |
| `500` | 500 VUs | 30s -> 150s -> 30s | Single cloud VM (4 vCPU+) |
| `1000` | 1,000 VUs | 30s -> 180s -> 30s | Dedicated load VM (8 vCPU+) |
| `5000` | 5,000 VUs | 1m -> 5m -> 1m | Grafana Cloud / 4+ k6 Pods |
| `10000` | 10,000 VUs | 2m -> 8m -> 2m | Grafana Cloud / 8+ k6 Pods |

## Running Tests

### 1. Local Staging Smoke Test (100 VUs)
```bash
k6 run --env BASE_URL=http://127.0.0.1:3099 --env PROFILE=100 load-tests/k6/k6-staged-load.js
```

### 2. Cloud Staging / Target Test (1,000 VUs)
```bash
k6 run --env BASE_URL=https://premium-telecast.vercel.app --env PROFILE=1000 load-tests/k6/k6-staged-load.js
```

### 3. Enterprise 10,000 Simultaneous Users (Grafana Cloud k6 Distributed)
```bash
k6 cloud --env BASE_URL=https://premium-telecast.vercel.app --env PROFILE=10000 load-tests/k6/k6-staged-load.js
```
