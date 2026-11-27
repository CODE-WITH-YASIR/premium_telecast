"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import {
  Radio,
  Search,
  ShieldCheck,
  RotateCw,
  Tv,
  ArrowRight,
  X,
  Film,
  Baby,
} from "lucide-react";
import { useEnglishChannels } from "@/hooks/useEnglishChannels";
import { useDebounce } from "@/hooks/useDebounce";
import { EnglishChannelCard } from "@/components/english/EnglishChannelCard";
import { ProgressiveGrid } from "@/components/ui/ProgressiveGrid";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import type { EnglishCategory } from "@/lib/english/types";
import { formatRelativeTime, cn } from "@/lib/utils";

const CATEGORIES: Array<{ id: EnglishCategory | "all"; label: string }> = [
  { id: "all", label: "All Channels" },
  { id: "Entertainment", label: "Entertainment" },
  { id: "Movies", label: "Movies" },
  { id: "Kids", label: "Kids & Cartoons" },
  { id: "Animation", label: "Animation" },
  { id: "News", label: "News" },
  { id: "Sports", label: "Sports" },
  { id: "Music", label: "Music" },
  { id: "Documentary", label: "Documentary & Science" },
  { id: "Family", label: "Family" },
  { id: "Comedy", label: "Comedy" },
  { id: "Lifestyle", label: "Lifestyle" },
];

export default function EnglishTvPage() {
  const [selectedCategory, setSelectedCategory] = useState<EnglishCategory | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedQuery = useDebounce(searchQuery, 220);

  const {
    channels,
    verifiedCount,
    loading,
    refreshing,
    error,
    lastUpdated,
    stats,
    refresh,
  } = useEnglishChannels({
    category: selectedCategory,
    query: debouncedQuery,
  });

  const featured = useMemo(
    () => channels.find((c) => c.featured) || channels[0] || null,
    [channels]
  );

  return (
    <div className="page-container pt-4 sm:pt-8">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-slate-400/15 bg-gradient-to-tr from-[#0d1426] via-[#090e1a] to-[#13192e] p-4 sm:p-8 lg:p-10 shadow-2xl backdrop-blur-2xl">
        <div className="absolute -right-16 -top-16 h-72 w-72 rounded-full bg-cyan-400/15 blur-3xl pointer-events-none" />
        <div className="absolute -left-16 -bottom-16 h-72 w-72 rounded-full bg-indigo-500/15 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-4 sm:gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-400/10 px-3 py-0.5 sm:px-3.5 sm:py-1 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-cyan-300 shadow-sm">
              <Radio className="h-3 w-3 sm:h-3.5 sm:w-3.5 animate-pulse" />
              <span>100% Verified English Channels</span>
            </div>

            <h1 className="mt-2 sm:mt-3 text-2xl font-extrabold tracking-tight text-slate-50 sm:text-4xl lg:text-5xl">
              English Live{" "}
              <span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-indigo-400 bg-clip-text text-transparent">
                TV
              </span>
            </h1>

            <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-slate-300/80 leading-relaxed">
              Verified English-language entertainment, Hollywood movies, kids cartoons, global news, sports, and documentaries — strictly tested for live playback.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Link
                href="/english-kids"
                className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/35 bg-indigo-500/15 px-3.5 py-1.5 text-xs font-bold text-indigo-200 hover:bg-indigo-500/25 transition"
              >
                <Baby className="h-3.5 w-3.5" />
                <span>English Kids Hub →</span>
              </Link>
              <Link
                href="/english-movies"
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/15 px-3.5 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-400/25 transition"
              >
                <Film className="h-3.5 w-3.5" />
                <span>English Movies →</span>
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 rounded-xl sm:rounded-2xl border border-slate-400/15 bg-slate-900/60 px-3 py-2 sm:px-4 sm:py-3 backdrop-blur-xl">
              <div className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg sm:rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div>
                <p className="text-[10px] sm:text-[11px] font-bold text-white uppercase tracking-wider">
                  Verified Catalog
                </p>
                <p suppressHydrationWarning className="text-[11px] sm:text-xs text-emerald-400 font-semibold">
                  {verifiedCount} Playable English Channels
                </p>
              </div>
            </div>

            <button
              type="button"
              suppressHydrationWarning
              onClick={() => refresh()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl sm:rounded-2xl border border-slate-400/20 bg-slate-900/60 px-3 py-2 sm:px-4 sm:py-3 text-xs font-semibold text-slate-200 hover:bg-slate-800/80 hover:text-white transition disabled:opacity-50 active:scale-95"
            >
              <RotateCw className={cn("h-3.5 w-3.5 text-cyan-300", refreshing && "animate-spin")} />
              <span>{refreshing ? "Refreshing…" : "Refresh"}</span>
            </button>
          </div>
        </div>

        {stats && (
          <div className="mt-4 sm:mt-6 flex flex-wrap items-center gap-2 sm:gap-4 border-t border-slate-400/15 pt-3 sm:pt-4 text-[10px] sm:text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5" suppressHydrationWarning>
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Playable Rate: <strong className="text-white font-mono">{stats.availabilityRate}%</strong>
            </span>
            <span className="hidden sm:inline">•</span>
            <span suppressHydrationWarning>
              Avg Latency: <strong className="text-white font-mono">{stats.averageLatencyMs}ms</strong>
            </span>
            <span className="hidden sm:inline">•</span>
            <span suppressHydrationWarning>
              Last Verified: <strong className="text-white font-mono">{formatRelativeTime(lastUpdated)}</strong>
            </span>
          </div>
        )}
      </div>

      {/* Featured Channel Spotlight */}
      {featured && !debouncedQuery && selectedCategory === "all" && (
        <div className="mt-4 sm:mt-8 overflow-hidden rounded-2xl sm:rounded-3xl border border-slate-400/15 bg-gradient-to-r from-[#131c31]/75 to-[#090e1a]/90 p-4 sm:p-6 backdrop-blur-2xl shadow-xl">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3 sm:gap-4">
              <div className="flex h-12 w-12 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-xl sm:rounded-2xl border border-slate-400/20 bg-black/50 p-2">
                {featured.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={featured.logo_url} alt={featured.name} className="h-full w-full object-contain" />
                ) : (
                  <Tv className="h-6 w-6 text-cyan-300" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="rounded-md border border-cyan-400/35 bg-cyan-400/10 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold text-cyan-300">
                    FEATURED ENGLISH
                  </span>
                  <span className="text-[9px] sm:text-[10px] text-emerald-400 font-mono font-semibold">● ONLINE</span>
                </div>
                <h2 className="mt-0.5 sm:mt-1 text-lg font-bold text-white sm:text-2xl">{featured.name}</h2>
                <p className="text-[11px] sm:text-xs text-slate-400">
                  {featured.category} · English Live {featured.resolution ? `· ${featured.resolution}` : ""}
                </p>
              </div>
            </div>

            <Link
              href={`/english/${featured.id}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl sm:rounded-2xl bg-gradient-to-r from-[#ff5e3a] to-[#ffb703] px-4 py-2.5 sm:px-6 sm:py-3 text-xs sm:text-sm font-bold text-slate-950 shadow-lg shadow-[#ff5e3a]/25 hover:brightness-110 active:scale-95 transition"
            >
              <span>Watch Live</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}

      {/* Search & Category Controls */}
      <div className="mt-5 sm:mt-8 flex flex-col gap-3 sm:gap-4">
        <div className="relative">
          <Search className="absolute left-3.5 sm:left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            suppressHydrationWarning
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search English channels (e.g. PBS Kids, Movies, News, Sports, Documentary)..."
            className="w-full rounded-xl sm:rounded-2xl border border-slate-400/20 bg-slate-900/50 py-2.5 sm:py-3.5 pl-10 sm:pl-11 pr-10 text-xs sm:text-sm text-white placeholder:text-slate-400 focus:border-cyan-400/60 focus:outline-none backdrop-blur-xl transition shadow-inner"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white transition"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1.5 no-scrollbar">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                suppressHydrationWarning
                onClick={() => setSelectedCategory(cat.id)}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-semibold transition backdrop-blur-xl active:scale-95",
                  active
                    ? "bg-cyan-400 text-slate-950 shadow-lg shadow-cyan-400/25 font-bold"
                    : "border border-slate-400/15 bg-slate-900/50 text-slate-300 hover:border-cyan-400/40 hover:text-white"
                )}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Channels Grid */}
      <div className="mt-5 sm:mt-8">
        {loading ? (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <Skeleton key={i} className="aspect-[3/4] w-full rounded-2xl sm:rounded-3xl" />
            ))}
          </div>
        ) : error && channels.length === 0 ? (
          <div className="rounded-2xl sm:rounded-3xl border border-slate-400/15 bg-slate-900/40 p-8 sm:p-12 text-center backdrop-blur-xl">
            <EmptyState
              icon={Tv}
              title="English Channels Temporarily Unavailable"
              description={error}
              action={{ label: "Retry", onClick: () => refresh() }}
            />
          </div>
        ) : channels.length === 0 ? (
          <div className="rounded-2xl sm:rounded-3xl border border-slate-400/15 bg-slate-900/40 p-8 sm:p-12 text-center backdrop-blur-xl">
            <EmptyState
              icon={Tv}
              title="No verified English streams match your filter"
              description="Try choosing another category or clearing your search query."
              action={{
                label: "Clear Filters",
                onClick: () => {
                  setSelectedCategory("all");
                  setSearchQuery("");
                },
              }}
            />
          </div>
        ) : (
          <div>
            <div className="mb-3 sm:mb-4 flex items-center justify-between text-xs text-slate-400">
              <p>
                Showing <span className="font-bold text-white">{channels.length}</span> verified English channel
                {channels.length === 1 ? "" : "s"}
              </p>
              <span className="flex items-center gap-1 text-emerald-400 text-[11px] sm:text-xs">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>4-Stage Playback Verified</span>
              </span>
            </div>

            <ProgressiveGrid
              items={channels}
              keyExtractor={(channel) => channel.id}
              renderItem={(channel) => <EnglishChannelCard channel={channel} />}
              initialCount={24}
              batchSize={24}
              className="grid grid-cols-2 gap-2.5 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
            />
          </div>
        )}
      </div>
    </div>
  );
}
