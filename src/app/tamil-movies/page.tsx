"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { Film, Search, RotateCw, Tv, X, ShieldCheck } from "lucide-react";
import { useTamilChannels } from "@/hooks/useTamilChannels";
import { useDebounce } from "@/hooks/useDebounce";
import { TamilChannelCard } from "@/components/tamil/TamilChannelCard";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { cn } from "@/lib/utils";

export default function TamilMoviesPage() {
  const { channels, loading, refreshing, error, refresh } = useTamilChannels({
    category: "Movies",
  });
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedQuery = useDebounce(searchQuery, 200);

  const displayed = useMemo(() => {
    if (!debouncedQuery.trim()) return channels;
    const q = debouncedQuery.trim().toLowerCase();
    return channels.filter((c) => c.name.toLowerCase().includes(q));
  }, [channels, debouncedQuery]);

  return (
    <div className="page-container pt-4 sm:pt-8">
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-slate-400/15 bg-gradient-to-tr from-[#0d1426] via-[#090e1a] to-[#1a1426] p-4 sm:p-8 lg:p-10 shadow-2xl">
        <div className="absolute -right-16 -top-16 h-72 w-72 rounded-full bg-amber-400/14 blur-3xl pointer-events-none" />
        <div className="absolute -left-16 -bottom-16 h-72 w-72 rounded-full bg-cyan-400/12 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/12 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-200">
              <Film className="h-3 w-3" />
              <span>Verified Tamil Cinema</span>
            </div>
            <h1 className="mt-2 sm:mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
              Tamil{" "}
              <span className="bg-gradient-to-r from-amber-300 via-orange-300 to-cyan-300 bg-clip-text text-transparent">
                Movies
              </span>
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-300/80 leading-relaxed">
              Verified, playback-tested Tamil movie channels and 24/7 Tamil cinema streams.
            </p>
            <div className="mt-3 flex flex-wrap gap-3 text-xs">
              <Link href="/english-movies" className="font-bold text-cyan-300 hover:underline">
                English Movies →
              </Link>
              <Link href="/tamil" className="font-bold text-amber-300 hover:underline">
                All Tamil TV →
              </Link>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-xl border border-slate-400/15 bg-slate-900/60 px-4 py-3">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <div>
                <p className="text-[10px] font-bold uppercase text-white">Verified Movies</p>
                <p className="text-xs font-semibold text-emerald-300">{channels.length} Online</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => refresh()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 bg-slate-900/60 px-4 py-3 text-xs font-semibold text-slate-200 hover:text-white transition"
            >
              <RotateCw className={cn("h-3.5 w-3.5 text-cyan-300", refreshing && "animate-spin")} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 relative">
        <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search verified Tamil movie channels (e.g. KTV, NH Tamil Gold, Thalaivar Hits, Suriyan TV)…"
          className="w-full rounded-2xl border border-slate-400/20 bg-slate-900/50 py-3 pl-11 pr-10 text-xs sm:text-sm text-white placeholder:text-slate-400 focus:border-cyan-400/60 focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="mt-6">
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="aspect-[3/4] w-full rounded-2xl" />
            ))}
          </div>
        ) : error && displayed.length === 0 ? (
          <EmptyState icon={Tv} title="Unable to load Tamil Movies" description={error} />
        ) : displayed.length === 0 ? (
          <EmptyState
            icon={Tv}
            title="No matching verified Tamil movie channels"
            description="Try clearing your search filter."
            action={{ label: "Clear Search", onClick: () => setSearchQuery("") }}
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {displayed.map((ch) => (
              <TamilChannelCard key={ch.id} channel={ch} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
