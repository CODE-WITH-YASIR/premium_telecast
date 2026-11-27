"use client";

import { use, useEffect, useState, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Share2,
  Radio,
  ShieldCheck,
  Zap,
  Info,
  Layers,
  Tv,
} from "lucide-react";
import { TamilPlayer } from "@/components/tamil/TamilPlayer";
import { ChannelLogo } from "@/components/channel/ChannelLogo";
import { FavoriteButton } from "@/components/channel/FavoriteButton";
import { LiveBadge } from "@/components/channel/LiveBadge";
import { useHistory } from "@/hooks/useHistory";
import { useEnglishChannels } from "@/hooks/useEnglishChannels";
import { EnglishChannelCard } from "@/components/english/EnglishChannelCard";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { formatRelativeTime } from "@/lib/utils";
import type { EnglishChannel, EnglishStream } from "@/lib/english/types";

export default function EnglishChannelDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { recordWatch } = useHistory();
  const { channels: allEnglishChannels } = useEnglishChannels();

  const [channel, setChannel] = useState<EnglishChannel | null>(null);
  const [streams, setStreams] = useState<EnglishStream[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [shared, setShared] = useState(false);

  const recordedIdRef = useRef<string | null>(null);

  const loadChannelData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/english/channels/${encodeURIComponent(id)}`);
      if (!res.ok) {
        setNotFound(true);
        return;
      }
      const data = await res.json();
      setChannel(data.channel);
      setStreams(
        data.channel.streams?.length > 0
          ? data.channel.streams
          : [
              {
                id: `${id}_primary`,
                channel_id: id,
                stream_url: data.channel.source_url,
                source: data.channel.name,
                protocol: "https",
                active: true,
                health_status: data.channel.health_status,
                health_score: data.channel.health_score,
                resolution: data.channel.resolution,
                latency_ms: data.channel.latency_ms,
                last_checked_at: data.channel.last_checked_at,
                last_success_at: data.channel.last_checked_at,
                consecutive_failures: 0,
                consecutive_successes: 3,
                http_status: 200,
                content_type: "application/vnd.apple.mpegurl",
                failure_reason: null,
                bitrate: null,
                created_at: Date.now(),
                updated_at: Date.now(),
              },
            ]
      );
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadChannelData();
  }, [loadChannelData]);

  useEffect(() => {
    if (channel && channel.id && recordedIdRef.current !== channel.id) {
      recordedIdRef.current = channel.id;
      void recordWatch(channel.id, channel.name, channel.logo_url || undefined);
    }
  }, [channel, recordWatch]);

  const { prevChannel, nextChannel } = useMemo(() => {
    if (!channel || allEnglishChannels.length < 2) return { prevChannel: null, nextChannel: null };
    const idx = allEnglishChannels.findIndex((c) => c.id === channel.id);
    if (idx === -1) return { prevChannel: null, nextChannel: null };
    const prev = allEnglishChannels[(idx - 1 + allEnglishChannels.length) % allEnglishChannels.length] || null;
    const next = allEnglishChannels[(idx + 1) % allEnglishChannels.length] || null;
    return { prevChannel: prev, nextChannel: next };
  }, [channel, allEnglishChannels]);

  const similarChannels = useMemo(() => {
    if (!channel) return [];
    return allEnglishChannels
      .filter((c) => c.id !== channel.id && c.category === channel.category)
      .slice(0, 6);
  }, [channel, allEnglishChannels]);

  const handleShare = useCallback(async () => {
    if (!channel) return;
    const url = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (navigator.share) {
        await navigator.share({ title: channel.name, url });
      } else {
        await navigator.clipboard.writeText(url);
        setShared(true);
        setTimeout(() => setShared(false), 2000);
      }
    } catch {
      // User cancelled
    }
  }, [channel]);

  if (loading) {
    return (
      <div className="page-container max-w-6xl pt-8">
        <Skeleton className="mb-6 aspect-video w-full rounded-3xl" />
        <Skeleton className="mb-3 h-8 w-1/2" />
        <Skeleton className="h-4 w-1/4" />
      </div>
    );
  }

  if (notFound || !channel) {
    return (
      <div className="page-container max-w-4xl pt-16">
        <div className="rounded-3xl border border-slate-400/15 bg-slate-900/40 p-12 backdrop-blur-xl">
          <EmptyState
            icon={Tv}
            title="English Channel Not Found"
            description="This channel may have been disabled or removed during stream verification."
            action={{ label: "Back to English TV", href: "/english" }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="page-container max-w-6xl pt-4 sm:pt-6">
      <Link
        href="/english"
        className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 hover:text-white transition active:scale-95"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to English Live TV</span>
      </Link>

      <div className="overflow-hidden rounded-2xl sm:rounded-3xl border border-slate-400/15 bg-black shadow-2xl">
        <TamilPlayer
          streams={streams}
          title={channel.name}
          enforceTamilAudio={false}
          exploreHref="/english"
          exploreLabel="Explore English TV"
          onPreviousChannel={prevChannel ? () => router.push(`/english/${prevChannel.id}`) : undefined}
          onNextChannel={nextChannel ? () => router.push(`/english/${nextChannel.id}`) : undefined}
        />
      </div>

      <div className="mt-4 sm:mt-6 rounded-2xl sm:rounded-3xl border border-slate-400/15 bg-slate-900/45 p-4 sm:p-6 backdrop-blur-xl shadow-xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="flex h-12 w-12 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-xl sm:rounded-2xl border border-slate-400/15 bg-black/50 p-2 shadow-inner">
              <ChannelLogo
                src={channel.logo_url}
                alt={`${channel.name} logo`}
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <div className="mb-1 flex items-center gap-1.5 sm:gap-2">
                <LiveBadge size="sm" />
                <span className="flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  VERIFIED STREAM
                </span>
              </div>
              <h1 className="text-xl font-bold tracking-tight text-white sm:text-3xl">
                {channel.name}
              </h1>
              <p className="mt-0.5 text-[11px] sm:text-xs text-slate-400 font-medium">
                {channel.category} · English Live Broadcast {channel.country ? `· ${channel.country}` : ""}{" "}
                {channel.resolution ? `· ${channel.resolution}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <FavoriteButton
              channelId={channel.id}
              channelName={channel.name}
              channelLogo={channel.logo_url || undefined}
              variant="full"
              className="border-slate-400/20 bg-slate-900/70 hover:bg-slate-800 text-xs py-1.5 px-3 sm:py-2 sm:px-3.5"
            />
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-400/20 bg-slate-900/70 px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-95"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{shared ? "Copied!" : "Share"}</span>
            </button>
          </div>
        </div>

        <div className="mt-4 sm:mt-6 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:gap-6 border-t border-slate-400/15 pt-3 sm:pt-4 text-[11px] sm:text-xs text-slate-400">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Radio className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-emerald-400 shrink-0" />
            <span>
              Health: <strong className="text-emerald-400">Online</strong>
            </span>
          </div>
          {channel.latency_ms && (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Zap className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-cyan-400 shrink-0" />
              <span>
                Latency: <strong className="text-white font-mono">{channel.latency_ms}ms</strong>
              </span>
            </div>
          )}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Layers className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-cyan-300 shrink-0" />
            <span>
              Sources: <strong className="text-white font-mono">{streams.length}</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Info className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-400 shrink-0" />
            <span suppressHydrationWarning className="truncate">
              Checked: <strong className="text-slate-200 font-mono">{formatRelativeTime(channel.last_checked_at)}</strong>
            </span>
          </div>
        </div>
      </div>

      {similarChannels.length > 0 && (
        <div className="mt-8 sm:mt-12">
          <h2 className="text-lg font-bold tracking-tight text-white sm:text-2xl">
            More English {channel.category} Channels
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">Verified live streams in the same category</p>

          <div className="mt-4 sm:mt-6 grid grid-cols-2 gap-2.5 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {similarChannels.map((c) => (
              <EnglishChannelCard key={c.id} channel={c} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
