"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { channelStore } from "@/lib/iptv/store";

/**
 * Subscribes to the shared channel store. Every component that calls this
 * hook reads the exact same underlying dataset — there is only ever one
 * lightweight request in flight at a time, no matter how many components
 * call this hook simultaneously.
 */
export function useChannels() {
  const state = useSyncExternalStore(
    channelStore.subscribe,
    channelStore.getSnapshot,
    channelStore.getServerSnapshot
  );

  useEffect(() => {
    void channelStore.refresh();
    channelStore.startPolling();
    return () => {
      // Polling remains active across client route transitions
    };
  }, []);

  const refresh = useCallback(() => channelStore.refresh({ force: true }), []);
  const loadFullCatalog = useCallback(() => channelStore.refresh({ full: true }), []);

  return {
    channels: state.channels,
    totalAvailable: state.totalAvailable,
    hasMore: state.hasMore,
    loading: state.loading,
    refreshing: state.refreshing,
    error: state.error,
    lastUpdated: state.lastUpdated,
    sourceResults: state.sourceResults,
    refresh,
    loadFullCatalog,
  };
}
