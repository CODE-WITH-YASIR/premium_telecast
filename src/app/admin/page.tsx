"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Shield,
  Plus,
  Trash2,
  Tv,
  Radio,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Loader2,
  ArrowLeft,
  Pencil,
  Star,
  Activity,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useChannels } from "@/hooks/useChannels";
import { useEnglishChannels } from "@/hooks/useEnglishChannels";
import { ChannelLogo } from "@/components/channel/ChannelLogo";
import { TamilHealthAdminSection } from "@/components/admin/TamilHealthAdminSection";
import { cn } from "@/lib/utils";

interface CustomChannel {
  id: string;
  name: string;
  stream_url: string;
  logo?: string;
  category: string;
  country: string;
  language: string;
  is_active: boolean;
  featured?: boolean;
  created_at: number;
}

interface ProbeSummary {
  status: string;
  latencyMs: number;
  manifestValid: boolean;
  segmentAvailable: boolean;
  contentDetected: boolean;
  failureReason: string | null;
  errorMessage: string | null;
  score: number;
}

const ADMIN_CATEGORIES = [
  "Entertainment",
  "Movies",
  "Kids",
  "Animation",
  "News",
  "Sports",
  "Music",
  "Documentary",
  "Family",
  "Comedy",
  "Lifestyle",
  "Religious",
  "General",
  "Custom",
];

export default function AdminPage() {
  const { user, isAdmin, sessionToken, loading: authLoading } = useAuth();
  const { channels, refresh: refreshCatalog } = useChannels();
  const { verifiedCount: englishVerifiedCount } = useEnglishChannels();

  const [customChannels, setCustomChannels] = useState<CustomChannel[]>([]);
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Add/Edit form fields
  const [name, setName] = useState("");
  const [streamUrl, setStreamUrl] = useState("");
  const [logo, setLogo] = useState("");
  const [category, setCategory] = useState("Entertainment");
  const [country, setCountry] = useState("IN");
  const [language, setLanguage] = useState("Tamil");
  const [featured, setFeatured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Playback test probe state
  const [probingUrl, setProbingUrl] = useState<string | null>(null);
  const [probeResults, setProbeResults] = useState<Record<string, ProbeSummary>>({});

  const getAuthHeaders = useCallback(
    (extraHeaders: Record<string, string> = {}) => ({
      ...extraHeaders,
      ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
    }),
    [sessionToken]
  );

  const loadCustomChannels = useCallback(async () => {
    setLoadingChannels(true);
    try {
      const res = await fetch("/api/admin/channels", {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json();
        setCustomChannels(data.channels || []);
      }
    } catch (err) {
      console.error("Failed to load admin channels:", err);
    } finally {
      setLoadingChannels(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    if (isAdmin) {
      void loadCustomChannels();
    }
  }, [isAdmin, loadCustomChannels]);

  function resetForm() {
    setEditingId(null);
    setName("");
    setStreamUrl("");
    setLogo("");
    setCategory("Entertainment");
    setCountry("IN");
    setLanguage("Tamil");
    setFeatured(false);
  }

  function startEdit(c: CustomChannel) {
    setEditingId(c.id);
    setName(c.name);
    setStreamUrl(c.stream_url);
    setLogo(c.logo || "");
    setCategory(c.category || "Entertainment");
    setCountry(c.country || "IN");
    setLanguage(c.language || "English");
    setFeatured(Boolean(c.featured));
    setShowAddForm(true);
  }

  async function handleSaveChannel(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const method = editingId ? "PATCH" : "POST";
      const payload = editingId
        ? { id: editingId, name, stream_url: streamUrl, logo, category, country, language, featured }
        : { name, stream_url: streamUrl, logo, category, country, language, featured };

      const res = await fetch("/api/admin/channels", {
        method,
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setFeedback(editingId ? "Channel updated successfully!" : "Channel created successfully!");
        resetForm();
        setShowAddForm(false);
        await loadCustomChannels();
        await refreshCatalog();
      } else {
        const d = await res.json();
        setFeedback(d.error || "Failed to save channel");
      }
    } catch {
      setFeedback("Network error while saving channel");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(id: string, active: boolean) {
    try {
      await fetch("/api/admin/channels", {
        method: "PUT",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ id, is_active: !active }),
      });
      await loadCustomChannels();
      await refreshCatalog();
    } catch (e) {
      console.error(e);
    }
  }

  async function handleToggleFeatured(id: string, isFeatured: boolean) {
    try {
      await fetch("/api/admin/channels", {
        method: "PUT",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ id, featured: !isFeatured }),
      });
      await loadCustomChannels();
      await refreshCatalog();
    } catch (e) {
      console.error(e);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Are you sure you want to delete this custom channel?")) return;
    try {
      await fetch(`/api/admin/channels?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
      await loadCustomChannels();
      await refreshCatalog();
    } catch (e) {
      console.error(e);
    }
  }

  async function handleTestPlayback(url: string, key: string) {
    if (!url.trim()) return;
    setProbingUrl(key);
    try {
      const res = await fetch("/api/admin/probe", {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ stream_url: url.trim() }),
      });
      const data = await res.json();
      if (data.result) {
        setProbeResults((prev) => ({ ...prev, [key]: data.result }));
      }
    } catch {
      // ignore
    } finally {
      setProbingUrl(null);
    }
  }

  if (authLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <Shield className="mx-auto h-16 w-16 text-rose-500/80" />
        <h1 className="mt-4 text-2xl font-bold text-white">Access Restricted</h1>
        <p className="mt-2 text-sm text-white/60">
          This section is reserved for platform administrators.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-black"
        >
          Return to Home
        </Link>
      </div>
    );
  }

  const formProbe = probeResults["form"];

  return (
    <div className="page-container pt-8">
      <Link
        href="/profile"
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white transition"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Profile
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs font-semibold text-cyan-300">
            <Shield className="h-3.5 w-3.5" />
            <span>Administrator Console</span>
          </div>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Content &amp; Stream Management</h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Add, edit, test playback, manage featured channels, and inspect Tamil &amp; English verified stream health.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (showAddForm) {
              setShowAddForm(false);
              resetForm();
            } else {
              resetForm();
              setShowAddForm(true);
            }
          }}
          className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-indigo-400 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/20 hover:brightness-110 transition"
        >
          <Plus className="h-4 w-4" />
          <span>{showAddForm ? "Hide Form" : "Add Channel"}</span>
        </button>
      </div>

      {/* Platform Stats */}
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-3xl border border-slate-400/15 bg-slate-900/45 p-5 backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-400">Global IPTV Catalog</p>
            <Radio className="h-5 w-5 text-cyan-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-white">{channels.length.toLocaleString()}</p>
          <p className="mt-1 text-xs text-emerald-400">Indexed live feeds</p>
        </div>

        <div className="rounded-3xl border border-slate-400/15 bg-slate-900/45 p-5 backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-400">Verified English TV</p>
            <Tv className="h-5 w-5 text-indigo-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-white">{englishVerifiedCount}</p>
          <p className="mt-1 text-xs text-indigo-300">4-stage playable</p>
        </div>

        <div className="rounded-3xl border border-slate-400/15 bg-slate-900/45 p-5 backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-400">Custom Managed Feeds</p>
            <Star className="h-5 w-5 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-white">{customChannels.length}</p>
          <p className="mt-1 text-xs text-amber-300">
            {customChannels.filter((c) => c.featured).length} featured
          </p>
        </div>

        <div className="rounded-3xl border border-slate-400/15 bg-slate-900/45 p-5 backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-400">Admin Session</p>
            <Shield className="h-5 w-5 text-emerald-400" />
          </div>
          <p className="mt-2 text-lg font-bold text-white truncate">{user?.name || user?.email}</p>
          <p className="mt-1 text-xs text-slate-400 truncate">{user?.email}</p>
        </div>
      </div>

      {feedback && (
        <div className="mt-6 rounded-2xl border border-cyan-400/35 bg-cyan-400/10 p-4 text-xs text-white">
          {feedback}
        </div>
      )}

      {/* Add / Edit Channel Form */}
      {showAddForm && (
        <form
          onSubmit={handleSaveChannel}
          className="mt-8 rounded-3xl border border-slate-400/20 bg-slate-900/65 p-6 sm:p-8 backdrop-blur-2xl shadow-2xl"
        >
          <h2 className="text-lg font-bold text-white">
            {editingId ? "Edit Channel Details" : "Add New Authorized Channel"}
          </h2>
          <p className="text-xs text-slate-400">
            Test stream playback before publishing to ensure zero broken channels.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Channel Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Polimer News"
                className="input"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Stream HLS URL (.m3u8) *</label>
              <div className="flex gap-2">
                <input
                  type="url"
                  required
                  value={streamUrl}
                  onChange={(e) => setStreamUrl(e.target.value)}
                  placeholder="https://example.com/live/stream.m3u8"
                  className="input flex-1"
                />
                <button
                  type="button"
                  onClick={() => void handleTestPlayback(streamUrl, "form")}
                  disabled={!streamUrl || probingUrl === "form"}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-400/15 px-3.5 text-xs font-bold text-cyan-200 hover:bg-cyan-400/25 disabled:opacity-50"
                >
                  {probingUrl === "form" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Activity className="h-3.5 w-3.5" />
                  )}
                  <span>Test</span>
                </button>
              </div>
              {formProbe && (
                <p
                  className={cn(
                    "mt-1.5 text-[11px] font-mono",
                    formProbe.status === "ONLINE" ? "text-emerald-400" : "text-rose-400"
                  )}
                >
                  {formProbe.status} · {formProbe.latencyMs}ms · Segment:{" "}
                  {formProbe.segmentAvailable ? "OK" : formProbe.failureReason || "Failed"}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Logo / Thumbnail URL</label>
              <input
                type="url"
                value={logo}
                onChange={(e) => setLogo(e.target.value)}
                placeholder="https://example.com/logo.png"
                className="input"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="input bg-[#0d1322]"
              >
                <option value="Tamil">Tamil</option>
                <option value="English">English</option>
                <option value="Hindi">Hindi</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="input bg-[#0d1322]"
              >
                {ADMIN_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Country Code</label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="IN, US, UK..."
                className="input"
              />
            </div>
          </div>

          <label className="mt-4 inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
              className="rounded border-slate-500 accent-cyan-400"
            />
            <span>Mark as Featured Channel</span>
          </label>

          <div className="mt-6 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                resetForm();
              }}
              className="rounded-xl border border-slate-400/20 px-5 py-2.5 text-xs font-medium text-slate-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-gradient-to-r from-[#ff5e3a] to-[#ffb703] px-6 py-2.5 text-xs font-bold text-slate-950 hover:brightness-110 disabled:opacity-50"
            >
              {saving ? "Saving…" : editingId ? "Save Changes" : "Publish Channel"}
            </button>
          </div>
        </form>
      )}

      {/* Custom Channels Table */}
      <div className="mt-10">
        <h2 className="text-xl font-bold text-white">Managed &amp; Featured Channels</h2>
        <p className="text-xs text-slate-400">
          Add, edit, test playback, toggle availability, and manage featured status.
        </p>

        {loadingChannels ? (
          <div className="py-12 text-center">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-cyan-400" />
          </div>
        ) : customChannels.length === 0 ? (
          <div className="mt-4 rounded-3xl border border-slate-400/15 bg-slate-900/40 p-12 text-center">
            <Tv className="mx-auto h-12 w-12 text-slate-500" />
            <h3 className="mt-3 text-base font-semibold text-white">No custom channels added yet</h3>
          </div>
        ) : (
          <div className="mt-4 overflow-hidden rounded-3xl border border-slate-400/15 bg-slate-900/40">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-400/15 bg-slate-900/60 text-slate-400">
                  <tr>
                    <th className="px-5 py-3.5 font-medium">Channel</th>
                    <th className="px-5 py-3.5 font-medium">Category</th>
                    <th className="px-5 py-3.5 font-medium">Country / Lang</th>
                    <th className="px-5 py-3.5 font-medium">Health Probe</th>
                    <th className="px-5 py-3.5 font-medium">Status</th>
                    <th className="px-5 py-3.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-400/10">
                  {customChannels.map((c) => {
                    const probe = probeResults[c.id];
                    return (
                      <tr key={c.id} className="hover:bg-slate-800/35 transition">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/50 p-1 border border-slate-400/15">
                              <ChannelLogo src={c.logo} alt={c.name} className="h-full w-full object-contain" />
                            </div>
                            <div>
                              <p className="font-semibold text-white">{c.name}</p>
                              <p className="text-[10px] text-slate-400 font-mono truncate max-w-[180px]">
                                {c.stream_url}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-slate-200">{c.category}</td>
                        <td className="px-5 py-4 text-slate-300">
                          {c.country} · {c.language}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleTestPlayback(c.stream_url, c.id)}
                              disabled={probingUrl === c.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-400/20 disabled:opacity-50"
                            >
                              {probingUrl === c.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Activity className="h-3 w-3" />
                              )}
                              <span>Test</span>
                            </button>
                            {probe && (
                              <span
                                className={cn(
                                  "text-[10px] font-mono font-bold",
                                  probe.status === "ONLINE" ? "text-emerald-400" : "text-rose-400"
                                )}
                              >
                                {probe.status} ({probe.latencyMs}ms)
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <button
                            type="button"
                            onClick={() => handleToggle(c.id, c.is_active)}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition",
                              c.is_active
                                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                                : "bg-slate-800 text-slate-400 border border-slate-600/30"
                            )}
                          >
                            {c.is_active ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                            {c.is_active ? "Active" : "Disabled"}
                          </button>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleFeatured(c.id, Boolean(c.featured))}
                              title={c.featured ? "Unfeature" : "Feature channel"}
                              className={cn(
                                "rounded-lg p-2 transition",
                                c.featured
                                  ? "text-amber-300 bg-amber-400/15"
                                  : "text-slate-400 hover:text-amber-300 hover:bg-white/5"
                              )}
                            >
                              <Star className={cn("h-4 w-4", c.featured && "fill-current")} />
                            </button>
                            <button
                              type="button"
                              onClick={() => startEdit(c)}
                              title="Edit channel"
                              className="rounded-lg p-2 text-cyan-300 hover:bg-cyan-400/10 transition"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <Link
                              href={`/channel/${c.id}`}
                              className="rounded-lg p-2 text-slate-300 hover:text-white hover:bg-white/5 transition"
                              title="Preview Channel"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleDelete(c.id)}
                              className="rounded-lg p-2 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition"
                              title="Delete Channel"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Tamil Stream Health Engine Section */}
      <TamilHealthAdminSection sessionToken={sessionToken} />
    </div>
  );
}
