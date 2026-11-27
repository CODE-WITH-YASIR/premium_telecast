"use client";

/**
 * Browser Codec & Network-Aware Adaptive Playback Utilities.
 *
 * Intentionally avoids statically importing `hls.js` so iOS/macOS Safari
 * (which use native HLS) and initial page bundles remain lightweight (~120KB).
 */

export interface PlaybackCapabilities {
  hlsJsSupported: boolean;
  nativeHlsSupported: boolean;
  h264Supported: boolean;
  hevcSupported: boolean;
  vp9Supported: boolean;
  av1Supported: boolean;
  isMobileViewport: boolean;
}

export interface NetworkAdaptationProfile {
  effectiveType: "slow-2g" | "2g" | "3g" | "4g" | "unknown";
  saveData: boolean;
  downlinkMbps: number | null;
  lowMemoryDevice: boolean;
  startLevel: number;
  capLevelToPlayerSize: boolean;
  maxBufferLength: number;
  maxMaxBufferLength: number;
  maxBufferSizeBytes: number;
  backBufferLength: number;
}

interface NetworkInformationLike {
  effectiveType?: "slow-2g" | "2g" | "3g" | "4g";
  saveData?: boolean;
  downlink?: number;
}

export function detectPlaybackCapabilities(
  video?: HTMLVideoElement | null,
  hlsJsSupported = false
): PlaybackCapabilities {
  if (typeof window === "undefined") {
    return {
      hlsJsSupported: false,
      nativeHlsSupported: false,
      h264Supported: true,
      hevcSupported: false,
      vp9Supported: false,
      av1Supported: false,
      isMobileViewport: false,
    };
  }

  const probe = video || document.createElement("video");
  const canPlay = (mime: string) => {
    try {
      const res = probe.canPlayType(mime);
      return res === "probably" || res === "maybe";
    } catch {
      return false;
    }
  };

  const mseSupports = (mime: string) => {
    try {
      return typeof MediaSource !== "undefined" && MediaSource.isTypeSupported(mime);
    } catch {
      return false;
    }
  };

  const nativeHlsSupported =
    canPlay("application/vnd.apple.mpegurl") || canPlay("application/x-mpegURL");
  const h264Supported =
    mseSupports('video/mp4; codecs="avc1.42E01E, mp4a.40.2"') ||
    canPlay('video/mp4; codecs="avc1.42E01E, mp4a.40.2"');
  const hevcSupported =
    mseSupports('video/mp4; codecs="hvc1.1.6.L93.B0"') ||
    canPlay('video/mp4; codecs="hvc1.1.6.L93.B0"') ||
    canPlay('video/mp4; codecs="hev1.1.6.L93.B0"');
  const vp9Supported = mseSupports('video/webm; codecs="vp9, opus"');
  const av1Supported = mseSupports('video/mp4; codecs="av01.0.05M.08"');
  const isMobileViewport = window.innerWidth < 768;

  return {
    hlsJsSupported,
    nativeHlsSupported,
    h264Supported,
    hevcSupported,
    vp9Supported,
    av1Supported,
    isMobileViewport,
  };
}

export function getNetworkAdaptationProfile(): NetworkAdaptationProfile {
  if (typeof window === "undefined") {
    return {
      effectiveType: "unknown",
      saveData: false,
      downlinkMbps: null,
      lowMemoryDevice: false,
      startLevel: -1,
      capLevelToPlayerSize: true,
      maxBufferLength: 30,
      maxMaxBufferLength: 60,
      maxBufferSizeBytes: 30 * 1000 * 1000,
      backBufferLength: 45,
    };
  }

  const nav = navigator as Navigator & {
    connection?: NetworkInformationLike;
    mozConnection?: NetworkInformationLike;
    webkitConnection?: NetworkInformationLike;
    deviceMemory?: number;
  };
  const conn = nav.connection || nav.mozConnection || nav.webkitConnection;
  const effectiveType = conn?.effectiveType || "unknown";
  const saveData = Boolean(conn?.saveData);
  const downlinkMbps = typeof conn?.downlink === "number" ? conn.downlink : null;
  const isMobile = window.innerWidth < 768;
  const lowMemoryDevice =
    (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2) || isMobile;

  const isConstrainedNetwork =
    saveData ||
    effectiveType === "slow-2g" ||
    effectiveType === "2g" ||
    effectiveType === "3g" ||
    (downlinkMbps !== null && downlinkMbps < 2.0);

  if (isConstrainedNetwork) {
    return {
      effectiveType,
      saveData,
      downlinkMbps,
      lowMemoryDevice,
      startLevel: 0,
      capLevelToPlayerSize: true,
      maxBufferLength: 12,
      maxMaxBufferLength: 24,
      maxBufferSizeBytes: 12 * 1000 * 1000,
      backBufferLength: 15,
    };
  }

  if (lowMemoryDevice) {
    return {
      effectiveType,
      saveData,
      downlinkMbps,
      lowMemoryDevice,
      startLevel: -1,
      capLevelToPlayerSize: true,
      maxBufferLength: 20,
      maxMaxBufferLength: 40,
      maxBufferSizeBytes: 20 * 1000 * 1000,
      backBufferLength: 25,
    };
  }

  return {
    effectiveType,
    saveData,
    downlinkMbps,
    lowMemoryDevice: false,
    startLevel: -1,
    capLevelToPlayerSize: true,
    maxBufferLength: 30,
    maxMaxBufferLength: 60,
    maxBufferSizeBytes: 30 * 1000 * 1000,
    backBufferLength: 45,
  };
}
