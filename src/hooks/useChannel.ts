"use client";

import { useEffect, useMemo, useState } from "react";
import { useChannels } from "./useChannels";
import type { Channel } from "@/lib/iptv/types";

interface UseChannelResult {
  channel: Channel | null;
  loading: boolean;
  error: string | null;
  notFound: boolean;
}

/**
 * Derives a channel from the lightweight shared client store first, and falls back to
 * GET /api/channels/:id (< 1KB) if the channel is beyond the top prioritized slice.
 */
export function useChannel(id: string): UseChannelResult {
  const { channels, loading: storeLoading, error: storeError } = useChannels();
  const inStore = useMemo(() => channels.find((c) => c.id === id) ?? null, [channels, id]);

  const [fetched, setFetched] = useState<Channel | null>(null);
  const [fetchingDetail, setFetchingDetail] = useState(false);
  const [detailMissing, setDetailMissing] = useState(false);

  useEffect(() => {
    setFetched(null);
    setDetailMissing(false);
  }, [id]);

  useEffect(() => {
    if (inStore || storeLoading) return;
    let cancelled = false;
    setFetchingDetail(true);

    fetch(`/api/channels/${encodeURIComponent(id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { channel?: Channel } | null) => {
        if (cancelled) return;
        if (data?.channel) {
          setFetched(data.channel);
        } else {
          setDetailMissing(true);
        }
      })
      .catch(() => {
        if (!cancelled) setDetailMissing(true);
      })
      .finally(() => {
        if (!cancelled) setFetchingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, inStore, storeLoading]);

  const channel = inStore ?? fetched;
  const loading = (!channel && storeLoading) || fetchingDetail;

  return {
    channel,
    loading,
    error: storeError,
    notFound: !loading && detailMissing && channel === null,
  };
}
