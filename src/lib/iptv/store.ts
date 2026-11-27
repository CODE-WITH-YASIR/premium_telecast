"use client";

import { CACHE_TTL_MS, AUTO_REFRESH_INTERVAL_MS } from "./config";
import type { Channel, SourceResult } from "./types";

const CACHE_KEY = "niyan-live-stream:channel-cache:v2";
const INITIAL_HIGH_PRIORITY_LIMIT = 450;

interface ChannelsApiResponse {
  channels: Channel[];
  total?: number;
  hasMore?: boolean;
  lastUpdated: number | null;
  sourceResults: SourceResult[];
  error: string | null;
}

/**
 * Fetches curated HTTPS-prioritized summary slice first (~95KB instead of 8.88MB) so mobile
 * browsers, tablets, and HomePage render instantaneously without exhausting memory or
 * overflowing the 5MB localStorage quota. Full index can be hydrated on demand via loadFull().
 */
async function fetchFromApi(
  signal: AbortSignal,
  force: boolean,
  full = false
): Promise<ChannelsApiResponse> {
  const params = new URLSearchParams({
    fields: "summary",
    prioritizeHttps: "1",
  });
  if (!full) {
    params.set("limit", String(INITIAL_HIGH_PRIORITY_LIMIT));
  }
  if (force) params.set("force", "true");

  const res = await fetch(`/api/channels?${params.toString()}`, {
    signal,
    cache: "default",
  });

  if (res.status === 429) {
    const retryAfter = res.headers.get("Retry-After");
    throw new Error(`Rate limited — please wait${retryAfter ? ` ${retryAfter}s` : ""} and try again.`);
  }

  const body = (await res.json()) as ChannelsApiResponse;

  if (!res.ok && body.channels.length === 0) {
    throw new Error(body.error ?? `Request failed (HTTP ${res.status})`);
  }

  return body;
}

export interface ChannelStoreState {
  channels: Channel[];
  totalAvailable: number;
  hasMore: boolean;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  sourceResults: SourceResult[];
  lastUpdated: number | null;
}

type Listener = () => void;

const SERVER_SNAPSHOT: ChannelStoreState = Object.freeze({
  channels: [],
  totalAvailable: 0,
  hasMore: false,
  loading: true,
  refreshing: false,
  error: null,
  sourceResults: [],
  lastUpdated: null,
});

class ChannelStore {
  private state: ChannelStoreState = { ...SERVER_SNAPSHOT };
  private listeners = new Set<Listener>();
  private inFlight: Promise<void> | null = null;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private abortController: AbortController | null = null;
  private hydrated = false;
  private loadedFull = false;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): ChannelStoreState => this.state;

  getServerSnapshot = (): ChannelStoreState => SERVER_SNAPSHOT;

  private setState(patch: Partial<ChannelStoreState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  private hydrateFromCache() {
    if (this.hydrated || typeof window === "undefined") return;
    this.hydrated = true;
    try {
      const raw = window.localStorage.getItem(CACHE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        channels: Channel[];
        totalAvailable?: number;
        hasMore?: boolean;
        lastUpdated: number;
      };
      if (Array.isArray(parsed.channels) && parsed.channels.length > 0) {
        this.setState({
          channels: parsed.channels,
          totalAvailable: parsed.totalAvailable ?? parsed.channels.length,
          hasMore: Boolean(parsed.hasMore),
          lastUpdated: parsed.lastUpdated,
          loading: false,
        });
      }
    } catch {
      // ignore corrupted cache
    }
  }

  private persistToCache() {
    if (typeof window === "undefined") return;
    const { channels, totalAvailable, hasMore, lastUpdated } = this.state;
    const defer =
      typeof window.requestIdleCallback === "function" ? window.requestIdleCallback : setTimeout;
    defer(() => {
      try {
        // Keep localStorage payload well under 500KB so mobile quota never overflows
        const payload = JSON.stringify({
          channels: channels.slice(0, INITIAL_HIGH_PRIORITY_LIMIT),
          totalAvailable,
          hasMore,
          lastUpdated,
        });
        window.localStorage.setItem(CACHE_KEY, payload);
      } catch {
        // ignore quota limits safely
      }
    });
  }

  async refresh(options: { force?: boolean; full?: boolean } = {}): Promise<void> {
    this.hydrateFromCache();

    const wantFull = Boolean(options.full) || this.loadedFull;
    const isFresh =
      this.state.lastUpdated !== null &&
      Date.now() - this.state.lastUpdated < CACHE_TTL_MS &&
      (!options.full || this.loadedFull);

    if (isFresh && !options.force && this.state.channels.length > 0) {
      return;
    }

    if (this.inFlight) {
      return this.inFlight;
    }

    this.abortController?.abort();
    const controller = new AbortController();
    this.abortController = controller;

    const hasExistingData = this.state.channels.length > 0;
    this.setState({
      loading: !hasExistingData,
      refreshing: hasExistingData,
      error: null,
    });

    this.inFlight = (async () => {
      try {
        const result = await fetchFromApi(controller.signal, Boolean(options.force), wantFull);

        if (result.error && result.channels.length === 0) {
          this.setState({
            loading: false,
            refreshing: false,
            error:
              this.state.channels.length > 0
                ? `Unable to refresh channels (${result.error}). Showing previously loaded data.`
                : `Unable to load channels (${result.error}).`,
            sourceResults: result.sourceResults,
          });
          return;
        }

        if (wantFull) this.loadedFull = true;

        this.setState({
          channels: result.channels,
          totalAvailable: result.total ?? result.channels.length,
          hasMore: Boolean(result.hasMore),
          loading: false,
          refreshing: false,
          error: null,
          sourceResults: result.sourceResults,
          lastUpdated: result.lastUpdated,
        });
        this.persistToCache();
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        const message = err instanceof Error ? err.message : "Unable to load channels.";
        this.setState({
          loading: false,
          refreshing: false,
          error:
            this.state.channels.length > 0
              ? `Unable to refresh channels (${message}). Showing previously loaded data.`
              : message,
        });
      } finally {
        this.inFlight = null;
      }
    })();

    return this.inFlight;
  }

  startPolling() {
    if (typeof window === "undefined") return;
    this.stopPolling();

    const tick = () => {
      if (document.visibilityState === "visible") {
        void this.refresh();
      }
      this.pollTimer = setTimeout(tick, AUTO_REFRESH_INTERVAL_MS);
    };
    this.pollTimer = setTimeout(tick, AUTO_REFRESH_INTERVAL_MS);

    document.addEventListener("visibilitychange", this.handleVisibilityChange);
  }

  stopPolling() {
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    }
  }

  private handleVisibilityChange = () => {
    if (document.visibilityState === "visible") {
      void this.refresh();
    }
  };
}

export const channelStore = new ChannelStore();
