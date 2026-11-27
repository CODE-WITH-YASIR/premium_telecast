import { memo } from "react";
import Link from "next/link";
import { Play } from "lucide-react";
import { ChannelLogo } from "./ChannelLogo";
import { LiveBadge } from "./LiveBadge";
import { FavoriteButton } from "./FavoriteButton";
import type { Channel } from "@/lib/iptv/types";

interface ChannelCardProps {
  channel: Channel;
  onSelect?: (channel: Channel) => void;
  active?: boolean;
}

function ChannelCardInner({ channel, onSelect, active }: ChannelCardProps) {
  const meta = [channel.language, channel.country].filter(Boolean).join(" · ");

  const cardContent = (
    <>
      <div className="relative aspect-video w-full overflow-hidden bg-[radial-gradient(circle_at_center,rgba(34,211,238,0.09),rgba(7,10,18,0.88))] p-4 flex items-center justify-center border-b border-slate-400/10">
        <ChannelLogo
          src={channel.logo}
          alt={`${channel.name} logo`}
          className="h-full w-full object-contain filter drop-shadow-md transition-transform duration-300 group-hover:scale-105"
        />

        {/* Live status badge */}
        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5 z-10">
          <LiveBadge size="sm" />
        </div>

        {/* Stream quality indicator — derived from channel name if available */}
        <div className="absolute right-2.5 top-2.5 flex items-center gap-1 z-10">
          <span className="rounded-md bg-[#070a12]/75 px-1.5 py-0.5 text-[9px] font-bold text-cyan-300 font-mono backdrop-blur-md border border-cyan-400/25">
            {channel.name.includes("1080") ? "1080p" : channel.name.includes("720") ? "720p" : channel.name.includes("576") ? "576p" : channel.name.includes("480") ? "480p" : "HD"}
          </span>
        </div>

        {/* Hover play indicator */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#070a12]/40 opacity-0 backdrop-blur-[1.5px] transition-opacity duration-200 group-hover:opacity-100">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-tr from-cyan-400 to-indigo-500 text-slate-950 shadow-lg shadow-cyan-500/35">
            <Play className="h-4 w-4 fill-current ml-0.5" />
          </div>
        </div>

        {/* Favorite toggle button */}
        <div className="absolute right-2.5 bottom-2.5 z-10 opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-within:opacity-100">
          <FavoriteButton
            channelId={channel.id}
            channelName={channel.name}
            className="h-7 w-7 border-slate-400/25 bg-[#070a12]/80 backdrop-blur-md shadow-md"
          />
        </div>

        {/* Specular shimmer overlay on hover */}
        <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-cyan-400/[0.05] to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 pointer-events-none" />
      </div>

      <div className="flex flex-1 flex-col justify-between p-3.5 bg-gradient-to-b from-slate-900/35 to-transparent">
        <div>
          <h3 className="line-clamp-1 text-xs sm:text-sm font-bold text-slate-100 group-hover:text-cyan-300 transition-colors">
            {channel.name}
          </h3>
          <div className="mt-1.5 flex items-center gap-1.5 text-[10px] sm:text-[11px] text-slate-400">
            {channel.group && (
              <span className="line-clamp-1 rounded-md bg-slate-800/80 border border-slate-400/15 px-1.5 py-0.5 text-slate-200/90 font-medium">
                {channel.group}
              </span>
            )}
            {meta && <span className="line-clamp-1 truncate">{meta}</span>}
          </div>
        </div>
      </div>
    </>
  );

  const containerClass = `group relative flex flex-col overflow-hidden rounded-2xl border transition-all duration-250 ${
    active
      ? "border-cyan-400 bg-cyan-400/[0.10] shadow-[0_0_24px_rgba(34,211,238,0.30)] ring-1 ring-cyan-400"
      : "border-slate-400/15 bg-gradient-to-b from-[#131c31]/70 via-[#0d1322]/85 to-[#070a12]/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md hover:-translate-y-1 hover:border-cyan-400/50 hover:shadow-[0_18px_38px_-12px_rgba(34,211,238,0.24)] focus-visible:-translate-y-1"
  }`;

  if (onSelect) {
    return (
      <button
        type="button"
        onClick={() => {
          onSelect(channel);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        className={`${containerClass} text-left w-full`}
      >
        {cardContent}
      </button>
    );
  }

  return (
    <Link href={`/channel/${channel.id}`} className={containerClass}>
      {cardContent}
    </Link>
  );
}

export const ChannelCard = memo(ChannelCardInner, (prev, next) => {
  const a = prev.channel;
  const b = next.channel;
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.logo === b.logo &&
    a.group === b.group &&
    a.language === b.language &&
    a.country === b.country &&
    prev.active === next.active &&
    prev.onSelect === next.onSelect
  );
});
