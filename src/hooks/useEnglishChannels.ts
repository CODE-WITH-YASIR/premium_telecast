"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { EnglishCategory, EnglishChannel } from "@/lib/english/types";

interface UseEnglishChannelsOptions {
  category?: EnglishCategory | "all" | "kids-all";
  query?: string;
  autoRefresh?: boolean;
}

interface EnglishChannelsSnapshot {
  channels: EnglishChannel[];
  total: number;
  verifiedCount: number;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  lastUpdated: number | null;
  stats: {
    lastChecked: number | null;
    availabilityRate: number;
    averageLatencyMs: number;
  } | null;
}

const CLIENT_CACHE_TTL_MS = 60_000;

const EMPTY_SNAPSHOT: EnglishChannelsSnapshot = Object.freeze({
  channels: [],
  total: 0,
  verifiedCount: 0,
  loading: true,
  refreshing: false,
  error: null,
  lastUpdated: null,
  stats: null,
});

interface StoreEntry {
  state: EnglishChannelsSnapshot;
  listeners: Set<() => void>;
  inFlight: Promise<void> | null;
  fetchedAt: number;
}

const stores = new Map<string, StoreEntry>();

function getStoreKey(category: string, query: string): string {
  return `${category.toLowerCase()}::${query.trim().toLowerCase()}`;
}

function getEntry(key: string): StoreEntry {
  let entry = stores.get(key);
  if (!entry) {
    entry = {
      state: { ...EMPTY_SNAPSHOT },
      listeners: new Set(),
      inFlight: null,
      fetchedAt: 0,
    };
    stores.set(key, entry);
  }
  return entry;
}

function setEntryState(entry: StoreEntry, patch: Partial<EnglishChannelsSnapshot>) {
  entry.state = { ...entry.state, ...patch };
  for (const listener of entry.listeners) listener();
}

async function fetchStoreKey(category: string, query: string, force = false): Promise<void> {
  const key = getStoreKey(category, query);
  const entry = getEntry(key);

  const isFresh =
    entry.fetchedAt > 0 &&
    Date.now() - entry.fetchedAt < CLIENT_CACHE_TTL_MS &&
    entry.state.channels.length > 0;

  if (isFresh && !force) return;
  if (entry.inFlight) return entry.inFlight;

  setEntryState(entry, {
    loading: entry.state.channels.length === 0,
    refreshing: entry.state.channels.length > 0,
    error: null,
  });

  entry.inFlight = (async () => {
    try {
      const params = new URLSearchParams({ fields: "summary" });
      if (query) params.set("q", query);
      if (category && category !== "all") params.set("category", category);
      if (force) params.set("force", "true");

      const res = await fetch(`/api/english/channels?${params.toString()}`);
      if (!res.ok) {
        throw new Error(`Failed to load English channels (HTTP ${res.status})`);
      }

      const data = await res.json();
      entry.fetchedAt = Date.now();
      setEntryState(entry, {
        channels: data.channels || [],
        total: data.total || 0,
        verifiedCount: data.verifiedCount || 0,
        loading: false,
        refreshing: false,
        error: null,
        lastUpdated: data.lastUpdated || Date.now(),
        stats: data.stats || null,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to load English channels";
      setEntryState(entry, {
        loading: false,
        refreshing: false,
        error: entry.state.channels.length > 0 ? null : message,
      });
    } finally {
      entry.inFlight = null;
    }
  })();

  return entry.inFlight;
}

/**
 * Shared singleton store hook for verified English channels.
 * Eliminates duplicate requests across HomePage, English TV, English Kids, and English Movies.
 */
export function useEnglishChannels(options: UseEnglishChannelsOptions = {}) {
  const { category = "all", query = "", autoRefresh = false } = options;
  const key = getStoreKey(category, query);

  const subscribe = useCallback(
    (listener: () => void) => {
      const entry = getEntry(key);
      entry.listeners.add(listener);
      return () => entry.listeners.delete(listener);
    },
    [key]
  );

  const getSnapshot = useCallback(() => getEntry(key).state, [key]);
  const getServerSnapshot = useCallback(() => EMPTY_SNAPSHOT, []);

  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    void fetchStoreKey(category, query, false);
  }, [category, query]);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        void fetchStoreKey(category, query, false);
      }
    }, 60 * 1000);
    return () => clearInterval(interval);
  }, [autoRefresh, category, query]);

  const refresh = useCallback(() => fetchStoreKey(category, query, true), [category, query]);

  return {
    ...state,
    refresh,
  };
}
