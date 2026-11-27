import Link from "next/link";
import { Play, Sparkles, Tv, Radio, Info, ShieldCheck, Zap } from "lucide-react";
import { ChannelLogo } from "@/components/channel/ChannelLogo";
import { LiveBadge } from "@/components/channel/LiveBadge";
import { FavoriteButton } from "@/components/channel/FavoriteButton";
import type { Channel } from "@/lib/iptv/types";

export function Hero({ channel }: { channel: Channel }) {
  const meta = [channel.group, channel.country, channel.language].filter(Boolean).join(" · ");

  return (
    <section className="relative overflow-hidden border-b border-slate-400/15 bg-[#070a12]">
      {/* Obsidian Aurora Ambient Background */}
      <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/10 via-[#0d1322]/90 to-[#070a12] z-0" />
      <div className="orb-animate absolute -top-36 -left-24 h-[460px] w-[460px] rounded-full bg-cyan-400/18 blur-[140px] pointer-events-none" />
      <div className="orb-animate absolute top-1/4 right-6 h-96 w-96 rounded-full bg-indigo-500/18 blur-[150px] pointer-events-none" />
      <div className="absolute -bottom-28 left-1/3 h-80 w-80 rounded-full bg-[#ff5e3a]/12 blur-[130px] pointer-events-none" />

      {/* Subtle architectural grid overlay */}
      <div className="absolute inset-0 bg-[radial-gradient(rgba(148,163,184,0.12)_1px,transparent_1px)] [background-size:28px_28px] pointer-events-none opacity-35" />

      <div className="relative z-10 mx-auto flex max-w-[1680px] flex-col gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:py-20 md:flex-row md:items-center md:justify-between">
        {/* Left: Headline, Metadata & Actions */}
        <div className="flex flex-1 flex-col items-start gap-6 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <LiveBadge size="md" />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3.5 py-1 text-xs font-semibold text-cyan-200 backdrop-blur-md shadow-sm">
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              Featured Broadcast
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
              <Zap className="h-3 w-3" />
              1080p Ultra-HD
            </span>
          </div>

          <div>
            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black leading-[1.08] tracking-tight text-slate-50 drop-shadow-md">
              {channel.name}
            </h1>
            {meta && (
              <p className="mt-3 text-sm sm:text-base text-cyan-200/80 font-semibold tracking-wide">
                {meta}
              </p>
            )}
            <p className="mt-2.5 text-xs sm:text-sm text-slate-300/80 max-w-xl leading-relaxed">
              Experience global live television in frosted-glass clarity with adaptive HLS streaming, hardware-accelerated playback, and curated regional hubs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href={`/live?channel=${channel.id}`}
              className="group inline-flex items-center gap-3 rounded-full bg-gradient-to-r from-[#ff5e3a] via-[#ff7b3a] to-[#ffb703] px-7 py-3.5 text-sm font-extrabold text-slate-950 shadow-[0_8px_30px_rgba(255,94,58,0.40)] transition hover:brightness-110 hover:shadow-[0_10px_36px_rgba(255,94,58,0.55)] active:scale-95"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-black/20">
                <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
              </div>
              <span>Watch Live Now</span>
            </Link>

            <Link
              href={`/channel/${channel.id}`}
              className="inline-flex items-center gap-2 rounded-full border border-slate-400/20 bg-slate-900/60 px-5 py-3.5 text-sm font-semibold text-slate-100 backdrop-blur-xl transition hover:bg-slate-800/80 hover:border-cyan-400/45"
            >
              <Info className="h-4 w-4 text-cyan-300" />
              <span>Details</span>
            </Link>

            <FavoriteButton
              channelId={channel.id}
              channelName={channel.name}
              variant="full"
              className="border-slate-400/20 bg-slate-900/60 backdrop-blur-xl px-5 py-3.5 text-sm font-semibold hover:border-rose-400/50"
            />
          </div>

          {/* Feature Badges & Telemetry */}
          <div className="flex flex-wrap items-center gap-5 pt-3 border-t border-slate-400/15 text-xs text-slate-300/80">
            <div className="flex items-center gap-2">
              <Tv className="h-4 w-4 text-cyan-400" />
              <span>Adaptive HLS Stream</span>
            </div>
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-emerald-400" />
              <span>Global CDN Relay</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-indigo-400" />
              <span>Verified Playback</span>
            </div>
          </div>
        </div>

        {/* Right: Obsidian Aurora Glass Channel Spotlight Card */}
        <div className="w-full max-w-md shrink-0 md:w-[440px]">
          <Link
            href={`/live?channel=${channel.id}`}
            className="block relative group overflow-hidden rounded-3xl border border-slate-400/20 bg-gradient-to-b from-[#162038]/85 via-[#0f172a]/90 to-[#070a12]/95 p-6 sm:p-7 shadow-[0_24px_64px_rgba(2,6,23,0.85),inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-2xl transition duration-300 hover:-translate-y-1 hover:border-cyan-400/55 hover:shadow-[0_24px_64px_rgba(34,211,238,0.20)]"
          >
            {/* Holographic specular highlight */}
            <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-cyan-400/[0.06] to-indigo-400/[0.06] pointer-events-none" />

            <div className="relative aspect-video overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_center,rgba(34,211,238,0.12),rgba(7,10,18,0.92))] p-6 flex items-center justify-center border border-slate-400/15 shadow-inner group-hover:border-cyan-400/40 transition">
              <ChannelLogo
                src={channel.logo}
                alt={`${channel.name} logo`}
                className="h-full w-full object-contain filter drop-shadow-xl transition duration-300 group-hover:scale-105"
              />

              {/* Hover play pill */}
              <div className="absolute inset-0 flex items-center justify-center bg-[#070a12]/35 opacity-0 backdrop-blur-[2px] transition duration-200 group-hover:opacity-100">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-tr from-cyan-400 to-indigo-500 text-slate-950 shadow-xl shadow-cyan-500/35">
                  <Play className="h-5 w-5 fill-current ml-0.5" />
                </div>
              </div>

              <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-full bg-[#070a12]/80 px-2.5 py-1 backdrop-blur-md border border-emerald-400/25">
                <span className="text-[10px] font-mono text-emerald-300 font-bold">ON AIR</span>
                <div className="flex items-end gap-0.5 h-3 ml-1">
                  <span className="w-0.5 bg-emerald-400 rounded-full eq-bar-1" />
                  <span className="w-0.5 bg-cyan-400 rounded-full eq-bar-2" />
                  <span className="w-0.5 bg-emerald-400 rounded-full eq-bar-3" />
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between">
              <div>
                <span className="inline-block rounded-md bg-cyan-400/12 border border-cyan-400/25 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider text-cyan-300 font-bold">
                  {channel.group || "IPTV Broadcast"}
                </span>
                <p className="text-base font-bold text-slate-50 mt-1.5 group-hover:text-cyan-300 transition-colors">
                  {channel.name}
                </p>
              </div>
              <LiveBadge size="sm" />
            </div>
          </Link>
        </div>
      </div>
    </section>
  );
}
