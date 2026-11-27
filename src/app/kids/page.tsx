"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { Baby, Search, RotateCw, Tv, X, ShieldCheck, Sparkles, Globe } from "lucide-react";
import { useTamilChannels } from "@/hooks/useTamilChannels";
import { useEnglishChannels } from "@/hooks/useEnglishChannels";
import { useDebounce } from "@/hooks/useDebounce";
import { TamilChannelCard } from "@/components/tamil/TamilChannelCard";
import { EnglishChannelCard } from "@/components/english/EnglishChannelCard";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/States";
import { cn } from "@/lib/utils";

type KidsTab = "all" | "tamil" | "english";

export default function KidsPage() {
  const {
    channels: tamilKids,
    loading: tamilLoading,
    refreshing: tamilRefreshing,
    refresh: refreshTamil,
  } = useTamilChannels({ category: "Kids" });

  const {
    channels: englishKids,
    loading: englishLoading,
    refreshing: englishRefreshing,
    refresh: refreshEnglish,
  } = useEnglishChannels({ category: "kids-all" });

  const [activeTab, setActiveTab] = useState<KidsTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedQuery = useDebounce(searchQuery, 200);

  const loading = tamilLoading && englishLoading;
  const refreshing = tamilRefreshing || englishRefreshing;

  const filteredTamil = useMemo(() => {
    if (!debouncedQuery.trim()) return tamilKids;
    const q = debouncedQuery.trim().toLowerCase();
    return tamilKids.filter((c) => c.name.toLowerCase().includes(q));
  }, [tamilKids, debouncedQuery]);

  const filteredEnglish = useMemo(() => {
    if (!debouncedQuery.trim()) return englishKids;
    const q = debouncedQuery.trim().toLowerCase();
    return englishKids.filter(
      (c) => c.name.toLowerCase().includes(q) || c.category.toLowerCase().includes(q)
    );
  }, [englishKids, debouncedQuery]);

  const totalShown =
    activeTab === "tamil"
      ? filteredTamil.length
      : activeTab === "english"
        ? filteredEnglish.length
        : filteredTamil.length + filteredEnglish.length;

  function handleRefresh() {
    void refreshTamil();
    void refreshEnglish();
  }

  return (
    <div className="page-container pt-4 sm:pt-8">
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-slate-400/15 bg-gradient-to-tr from-[#0e1428] via-[#13122b] to-[#0b1020] p-4 sm:p-8 lg:p-10 shadow-2xl">
        <div className="absolute -right-16 -top-16 h-72 w-72 rounded-full bg-indigo-500/18 blur-3xl pointer-events-none" />
        <div className="absolute -left-16 -bottom-16 h-72 w-72 rounded-full bg-cyan-400/12 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/35 bg-indigo-500/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-indigo-200">
              <Baby className="h-3 w-3" />
              <span>Verified Kids &amp; Cartoons Hub</span>
            </div>

            <h1 className="mt-2 sm:mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
              Kids{" "}
              <span className="bg-gradient-to-r from-cyan-300 via-indigo-300 to-purple-300 bg-clip-text text-transparent">
                TV Live
              </span>
            </h1>

            <p className="mt-1.5 text-xs sm:text-sm text-slate-300/80 leading-relaxed">
              Separate, strictly verified Tamil Kids and English Kids cartoons — only channels that pass real 4-stage playback checks are listed.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
              <Link href="/tamil-kids" className="font-bold text-amber-300 hover:underline">
                Tamil Kids Dedicated Hub ({tamilKids.length}) →
              </Link>
              <Link href="/english-kids" className="font-bold text-cyan-300 hover:underline">
                English Kids Dedicated Hub ({englishKids.length}) →
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-slate-400/15 bg-slate-900/60 px-4 py-3">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <div>
                <p className="text-[10px] font-bold text-white uppercase tracking-wider">Verified Kids</p>
                <p className="text-xs text-emerald-300 font-semibold">
                  {tamilKids.length + englishKids.length} Online
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-400/20 bg-slate-900/60 px-4 py-3 text-xs font-semibold text-slate-200 hover:text-white transition"
            >
              <RotateCw className={cn("h-3.5 w-3.5 text-cyan-300", refreshing && "animate-spin")} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="mt-6 flex flex-col gap-3">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search verified kids channels…"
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

        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {[
            { id: "all" as KidsTab, label: "All Verified Kids", count: tamilKids.length + englishKids.length },
            { id: "tamil" as KidsTab, label: "Tamil Kids", count: tamilKids.length },
            { id: "english" as KidsTab, label: "English Kids & Animation", count: englishKids.length },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "shrink-0 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition",
                activeTab === tab.id
                  ? "bg-cyan-400 text-slate-950 font-bold shadow-lg shadow-cyan-400/25"
                  : "border border-slate-400/15 bg-slate-900/50 text-slate-300 hover:text-white"
              )}
            >
              <span>{tab.label}</span>
              <span className="rounded-full bg-black/20 px-1.5 py-0.5 text-[10px] font-mono">
                {tab.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Grids */}
      <div className="mt-6 space-y-10">
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <Skeleton key={i} className="aspect-[3/4] w-full rounded-2xl" />
            ))}
          </div>
        ) : totalShown === 0 ? (
          <EmptyState
            icon={Tv}
            title="No matching verified kids channels"
            description="Only streams verified for actual playback are listed."
            action={{ label: "Clear Search", onClick: () => setSearchQuery("") }}
          />
        ) : (
          <>
            {(activeTab === "all" || activeTab === "tamil") && filteredTamil.length > 0 && (
              <section>
                <div className="mb-3 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber-400" />
                  <h2 className="text-lg font-bold text-white">Tamil Kids ({filteredTamil.length})</h2>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                  {filteredTamil.map((ch) => (
                    <TamilChannelCard key={ch.id} channel={ch} />
                  ))}
                </div>
              </section>
            )}

            {(activeTab === "all" || activeTab === "english") && filteredEnglish.length > 0 && (
              <section>
                <div className="mb-3 flex items-center gap-2">
                  <Globe className="h-4 w-4 text-cyan-400" />
                  <h2 className="text-lg font-bold text-white">English Kids &amp; Animation ({filteredEnglish.length})</h2>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                  {filteredEnglish.map((ch) => (
                    <EnglishChannelCard key={ch.id} channel={ch} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
