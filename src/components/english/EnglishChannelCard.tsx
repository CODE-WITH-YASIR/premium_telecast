"use client";

import { memo } from "react";
import Link from "next/link";
import { Play, ShieldCheck, Star } from "lucide-react";
import { ChannelLogo } from "@/components/channel/ChannelLogo";
import { FavoriteButton } from "@/components/channel/FavoriteButton";
import { formatRelativeTime } from "@/lib/utils";
import type { EnglishChannel } from "@/lib/english/types";

interface EnglishChannelCardProps {
  channel: EnglishChannel;
}

export const EnglishChannelCard = memo(function EnglishChannelCard({
  channel,
}: EnglishChannelCardProps) {
  const isHd =
    channel.resolution?.includes("1080") ||
    channel.resolution?.includes("720") ||
    channel.name.toLowerCase().includes("hd");

  const lastCheckedText = channel.last_checked_at
    ? `Checked ${formatRelativeTime(channel.last_checked_at)}`
    : "Verified recently";

  return (
    <div className="group relative flex flex-col justify-between overflow-hidden rounded-2xl sm:rounded-3xl border border-slate-400/15 bg-gradient-to-b from-[#131c31]/75 via-[#0d1322]/90 to-[#070a12]/95 p-3 sm:p-4 backdrop-blur-xl shadow-[0_12px_30px_rgba(2,6,23,0.6),inset_0_1px_0_rgba(255,255,255,0.08)] transition-all duration-300 hover:-translate-y-1 hover:border-cyan-400/45 hover:shadow-[0_20px_44px_-12px_rgba(34,211,238,0.22)] active:scale-[0.98]">
      <div className="relative mb-2.5 sm:mb-3.5 flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-xl sm:rounded-2xl border border-slate-400/15 bg-[radial-gradient(circle_at_center,rgba(56,189,248,0.08),rgba(7,10,18,0.88))] p-2 sm:p-3 transition duration-300 group-hover:border-cyan-400/35">
        <ChannelLogo
          src={channel.logo_url}
          alt={channel.name}
          className="max-h-12 sm:max-h-16 w-auto max-w-full object-contain transition duration-300 group-hover:scale-105"
        />

        <div className="absolute top-2 left-2 flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-1.5 py-0.5 sm:px-2 sm:py-0.5 backdrop-blur-md">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-emerald-300">
            LIVE
          </span>
        </div>

        {channel.featured && (
          <div className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-400/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300 backdrop-blur-md">
            <Star className="h-2.5 w-2.5 fill-current" />
            <span>FEATURED</span>
          </div>
        )}

        <div className="absolute top-2 right-2 z-10">
          <FavoriteButton
            channelId={channel.id}
            channelName={channel.name}
            channelLogo={channel.logo_url || undefined}
            variant="icon"
            className="h-7 w-7 sm:h-8 sm:w-8 bg-[#070a12]/70 border border-slate-400/20 hover:bg-[#070a12]/90"
          />
        </div>

        <Link
          href={`/english/${channel.id}`}
          className="absolute inset-0 flex items-center justify-center bg-[#070a12]/45 opacity-0 backdrop-blur-[2px] transition duration-200 group-hover:opacity-100"
          aria-label={`Play ${channel.name}`}
        >
          <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-gradient-to-tr from-cyan-400 to-indigo-500 text-slate-950 shadow-xl shadow-cyan-500/35 transition duration-200 hover:scale-110">
            <Play className="h-4 w-4 sm:h-5 sm:w-5 fill-current translate-x-0.5" />
          </div>
        </Link>
      </div>

      <div className="flex flex-1 flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-1.5">
            <span className="rounded-md border border-slate-400/15 bg-slate-800/75 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-slate-200 truncate">
              {channel.category}
            </span>
            {isHd && (
              <span className="rounded-md border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 text-[8px] sm:text-[9px] font-bold text-cyan-300 font-mono shrink-0">
                {channel.resolution || "HD"}
              </span>
            )}
          </div>

          <Link href={`/english/${channel.id}`}>
            <h3 className="mt-1.5 text-xs sm:text-sm font-bold text-slate-50 line-clamp-1 group-hover:text-cyan-300 transition">
              {channel.name}
            </h3>
          </Link>
        </div>

        <div className="mt-2.5 sm:mt-3.5 flex items-center justify-between border-t border-slate-400/10 pt-2 sm:pt-2.5">
          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] text-emerald-400 font-medium overflow-hidden">
            <ShieldCheck className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-emerald-400 shrink-0" />
            <span suppressHydrationWarning className="truncate text-slate-400">
              {lastCheckedText}
            </span>
          </div>

          <Link
            href={`/english/${channel.id}`}
            className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-cyan-300 hover:text-cyan-200 transition shrink-0 ml-1.5"
          >
            <span>Watch</span>
            <Play className="h-2.5 w-2.5 sm:h-3 sm:w-3 fill-current" />
          </Link>
        </div>
      </div>
    </div>
  );
});
