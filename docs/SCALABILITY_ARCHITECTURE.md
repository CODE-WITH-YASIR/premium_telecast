# NIYAN Live Stream — Enterprise Scalability & Bandwidth Architecture

## 1. Live Video Delivery Bandwidth Engineering (10,000 Concurrent Viewers)

NIYAN NEVER proxies live video segments (`.ts`, `.m4s`, `.mp4`) or `.m3u8` playlists through the Next.js application backend. Video traffic flows **directly** from viewers' devices (`hls.js` / native iOS/macOS Safari HLS) to authorized broadcaster/CDN edge PoPs.

Formula:
$$\text{Aggregate Video Throughput (Gbps)} = \frac{10{,}000 \times \text{Bitrate (Mbps)}}{1000}$$

| Scenario | Per-Viewer Stream Bitrate | Aggregate Video Delivery (10,000 Viewers) | Peak Burst Overhead (+15% ABR / buffer refill) | Primary Serving Layer |
| --- | --- | --- | --- | --- |
| Mobile Data-Saver / 360p | 1 Mbps | **10 Gbps** (~1.25 GB/s) | ~11.5 Gbps | Third-party / Authorized Broadcaster CDN |
| SD / Mobile 480p-720p | 2 Mbps | **20 Gbps** (~2.50 GB/s) | ~23.0 Gbps | Third-party / Authorized Broadcaster CDN |
| HD 720p | 3 Mbps | **30 Gbps** (~3.75 GB/s) | ~34.5 Gbps | Third-party / Authorized Broadcaster CDN |
| Full HD 1080p | 5 Mbps | **50 Gbps** (~6.25 GB/s) | ~57.5 Gbps | Third-party / Authorized Broadcaster CDN |
| 1080p60 / High-Motion Sports | 8 Mbps | **80 Gbps** (~10.00 GB/s) | ~92.0 Gbps | Third-party / Authorized Broadcaster CDN |

### Traffic Isolation Breakdown (NIYAN vs CDN vs Video Providers)

1. **NIYAN Backend API Traffic (~150–400 Mbps origin; < 5% cache-miss pass-through)**:
   - Static bundles & pre-rendered pages (`/` `/tamil`, `/english`, `/kids`) served via **Vercel Edge Network / Cloudflare CDN**.
   - Catalog APIs (`/api/tamil/channels?fields=summary` ~24 KB, `/api/english/channels?fields=summary` ~65 KB, `/api/channels?limit=450&prioritizeHttps=1&fields=summary` ~95 KB) carry `Cache-Control: public, s-maxage=120..300, stale-while-revalidate=600..3600` headers.
   - Assuming 10,000 concurrent viewers refresh catalog/metadata ~1x every 3 minutes (~55 API RPS steady, ~500–1,000 API RPS during bursts), Edge CDN absorbs 95%+ of hits when `s-maxage` is warm.
2. **CDN Edge Static Asset & JSON Traffic**:
   - First-load JS/CSS (~120–130 KB gzipped), PWA icons, and Edge-cached JSON API responses (~1.5–4 Gbps aggregate burst at CDN edge only, offloaded from Node origin).
3. **External Stream Origin Providers (10–80 Gbps aggregate)**:
   - Public IPTV streams sourced from `iptv-org` origins vary heavily in origin capacity. NIYAN strictly uses Adaptive Bitrate (`hls.js` `capLevelToPlayerSize: true` + `navigator.connection` adaptation) and multi-stream failover (`TamilPlayer`), and cannot guarantee uninterrupted playback if an upstream public broadcaster's CDN throttles or goes offline.

---

## 2. Production Deployment & Scaling Configuration

### Recommended Stack (Cost-Conscious, Built on Current Provider)
Currently deployed on **Vercel** (`https://premium-telecast.vercel.app`).

| Tier | Recommended Provider Configuration | 1,000 Concurrent Users Estimate | 10,000 Concurrent Users Estimate |
| --- | --- | --- | --- |
| **Compute / Edge CDN** | Vercel Pro (`$20/mo/seat`) + Fluid Compute & Edge Network caching (`1 TB` bandwidth included; `$0.15/GB` overage if exceeded) or Cloudflare CDN proxy in front | **$20 – $65 / mo** | **$250 – $950 / mo** *(varies by CDN egress & function invocations; Free/Hobby tier will hit bandwidth/CPU limits)* |
| **Distributed Cache & Rate Limiting** | Upstash Redis Pay-as-you-go / Fixed (`UPSTASH_REDIS_REST_URL` + `TOKEN`) for cross-PoP cache + shared rate limiters & distributed cron locks | **$10 – $25 / mo** | **$60 – $150 / mo** *(or fixed cluster plan)* |
| **Pooled PostgreSQL (User State + Catalog Store)** | Supabase Pro (`$25/mo`) or Neon Launch/Scale with **PgBouncer Transaction Pooling (`:6543`)** using `db/schema.sql` | **$25 – $35 / mo** | **$90 – $250 / mo** *(upgraded compute + dedicated PgBouncer pooler)* |
| **Background Stream Probe Worker** | GitHub Actions Scheduled Cron (every 3h) or dedicated lightweight Worker VM (`$6–$12/mo` Hetzner/DO) running `scripts/sync-verified-catalogs.mjs` | **$0 – $6 / mo** | **$12 – $24 / mo** *(never run 4-minute 2,500-stream M3U8 probes inside serverless request handlers)* |
| **Monitoring & Error Tracking** | Sentry Team + Grafana Cloud / BetterStack Uptime checks on `/api/health` | **$0 – $29 / mo** | **$50 – $120 / mo** |
| **Total Estimated Monthly Cost** | *(Streaming video egress remains on external provider CDNs)* | **~$55 – $160 / mo** | **~$460 – $1,495 / mo** |

*(Note: Estimates reflect standard SaaS tier pricing models assuming NIYAN proxies zero video traffic. If NIYAN ever transitioned to hosting/re-streaming licensed video channels directly through Bunny/Cloudflare Stream CDN at 20 Gbps for 10,000 viewers, video egress alone adds several thousand dollars per month depending on watch hours.)*

---

## 3. Backup, Recovery & Operations

- **Database Backups**: Enable daily automated Point-in-Time Recovery (PITR) snapshots in Supabase/Neon plus weekly encrypted `pg_dump` exports of `users`, `user_favorites`, `watch_history`, and custom `channels`.
- **Snapshot Resiliency**: Pre-verified JSON snapshots (`data/tamil-health-store.json`, `data/english-health-store.json`) remain versioned in Git as a zero-DB emergency fallback.
- **Health Monitoring**: Alert on `/api/health` non-200 or `memory.heapUsedMB > 75%` of function limit or API `p95 > 500ms`.
