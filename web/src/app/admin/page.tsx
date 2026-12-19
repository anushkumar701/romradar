"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Shield,
  Check,
  X,
  LogOut,
  Plus,
  RefreshCw,
} from "lucide-react";

type Tab = "queue" | "sources" | "devices" | "reports" | "submissions" | "logs";

export default function AdminDashboardPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("queue");
  const [overview, setOverview] = useState<{
    pendingQueue?: number;
    totalReleases?: number;
    totalDevices?: number;
    activeSources?: number;
    openReports?: number;
    pendingSubmissions?: number;
    pipelineStatus?: "in_progress" | "finished" | "unknown";
    pipelineMessage?: string;
    pipelineUpdatedAt?: string | null;
    pipelineUrl?: string | null;
    heartbeatStale?: boolean;
    lastSuccessAt?: string | null;
    recentReleases?: {
      id: number;
      romName: string;
      romVersion: string | null;
      deviceName: string;
      deviceCodename: string;
      verificationStatus: string;
      releaseDate: string;
    }[];
    recentSources?: {
      id: number;
      name: string;
      type: string;
      isActive: boolean;
      createdAt: string;
    }[];
  }>({});
  const [releases, setReleases] = useState<any[]>([]);
  const [sources, setSources] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [brands, setBrands] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState("");

  // Add Source Form
  const [srcType, setSrcType] = useState("telegram_channel");
  const [srcName, setSrcName] = useState("");
  const [srcUrl, setSrcUrl] = useState("");
  const [srcExtId, setSrcExtId] = useState("");

  // Add Device Form
  const [devBrandId, setDevBrandId] = useState<number>(0);
  const [devName, setDevName] = useState("");
  const [devCodename, setDevCodename] = useState("");
  const [devAliases, setDevAliases] = useState("");

  const loadAll = async () => {
    setLoading(true);
    setActionError("");
    try {
      const ov = await fetch("/api/admin/overview");
      if (ov.status === 401) {
        router.push("/admin/login");
        return;
      }
      if (!ov.ok) throw new Error("Failed to load overview.");
      setOverview(await ov.json());
      const responses = await Promise.all([
        fetch("/api/admin/queue"),
        fetch("/api/admin/sources"),
        fetch("/api/admin/devices"),
        fetch("/api/admin/reports"),
        fetch("/api/admin/submissions"),
        fetch("/api/admin/logs"),
      ]);
      if (responses.some((r) => !r.ok)) {
        throw new Error("One or more admin endpoints returned an error.");
      }
      const [q, s, d, r, sub, lg] = await Promise.all(responses.map((x) => x.json()));
      setReleases(q.releases ?? []);
      setSources(s.sources ?? []);
      setDevices(d.devices ?? []);
      const loadedBrands = d.brands ?? [];
      setBrands(loadedBrands);
      if (loadedBrands.length > 0 && !devBrandId) {
        setDevBrandId(loadedBrands[0].id);
      }
      setReports(r.reports ?? []);
      setSubmissions(sub.submissions ?? []);
      setLogs(lg.logs ?? []);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to load admin dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const runMutation = async (url: string, method: string, payload: unknown, onOk?: () => void) => {
    setActionError("");
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        setActionError(typeof errBody.error === "string" ? errBody.error : "Action failed.");
        return;
      }
      onOk?.();
      await loadAll();
    } catch {
      setActionError("Network error while performing action.");
    }
  };

  const updateReleaseStatus = (releaseId: number, verificationStatus: string) =>
    runMutation("/api/admin/queue", "PATCH", { releaseId, verificationStatus });

  const toggleSourceActive = (id: number, isActive: boolean) =>
    runMutation("/api/admin/sources", "PATCH", { id, isActive: !isActive });

  const addSource = (e: React.FormEvent) => {
    e.preventDefault();
    runMutation(
      "/api/admin/sources",
      "POST",
      {
        type: srcType,
        name: srcName,
        url: srcUrl,
        externalId: srcExtId || null,
        reliabilityScore: 80,
      },
      () => {
        setSrcName("");
        setSrcUrl("");
        setSrcExtId("");
      }
    );
  };

  const addDevice = (e: React.FormEvent) => {
    e.preventDefault();
    runMutation(
      "/api/admin/devices",
      "POST",
      {
        brandId: Number(devBrandId),
        name: devName,
        codename: devCodename.toLowerCase(),
        aliases: devAliases
          .split(",")
          .map((a) => a.trim().toLowerCase())
          .filter(Boolean),
      },
      () => {
        setDevName("");
        setDevCodename("");
        setDevAliases("");
      }
    );
  };

  const logout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
  };

  const updateReportStatus = (id: number, status: string) =>
    runMutation("/api/admin/reports", "PATCH", { id, status });

  const updateSubmissionStatus = (id: number, status: string) =>
    runMutation("/api/admin/submissions", "PATCH", { id, status });

  const promoteSubmission = (id: number) =>
    runMutation("/api/admin/submissions", "PATCH", { id, action: "promote" });

  if (loading) return <div className="text-slate-400">Loading admin dashboard...</div>;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Shield className="w-7 h-7 text-emerald-400" />
          <h1 className="text-3xl font-bold text-white">Admin Dashboard</h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={loadAll}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button
            onClick={logout}
            className="px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      {/* Pipeline Status Banner */}
      <div className="rounded-2xl border border-slate-800 bg-[#121821] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold border ${
              overview.pipelineStatus === "in_progress"
                ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                : overview.pipelineStatus === "finished"
                ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                : "bg-slate-800 text-slate-300 border-slate-700"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                overview.pipelineStatus === "in_progress"
                  ? "bg-amber-400 animate-pulse"
                  : overview.pipelineStatus === "finished"
                  ? "bg-emerald-400"
                  : "bg-slate-400"
              }`}
            />
            {overview.pipelineStatus === "in_progress"
              ? "Searching / In Progress"
              : overview.pipelineStatus === "finished"
              ? "Finished"
              : "Status Unknown"}
          </span>
          <span className="text-sm text-slate-200">
            {overview.pipelineMessage ?? "Checking pipeline status..."}
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          {overview.pipelineUpdatedAt && (
            <span>Updated: {new Date(overview.pipelineUpdatedAt).toLocaleString()}</span>
          )}
          {overview.pipelineUrl && (
            <a
              href={overview.pipelineUrl}
              target="_blank"
              rel="noreferrer"
              className="text-emerald-400 hover:text-emerald-300 underline"
            >
              View Run →
            </a>
          )}
        </div>
      </div>

      {/* Stale Heartbeat Warning */}
      {overview.heartbeatStale && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-center justify-between gap-2">
          <span>
            Warning: No successful collector heartbeat recorded in the last 2 hours.
            {overview.lastSuccessAt
              ? ` Last success: ${new Date(overview.lastSuccessAt).toLocaleString()}.`
              : " No success heartbeat recorded yet."}
          </span>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-800 bg-[#121821] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Recently Added ROMs</h2>
            <span className="text-xs text-slate-400">Latest {overview.recentReleases?.length ?? 0}</span>
          </div>
          <div className="space-y-2">
            {(overview.recentReleases ?? []).map((rel) => (
              <a
                key={rel.id}
                href={`/roms/${rel.id}`}
                className="flex items-center justify-between gap-2 rounded-lg bg-[#0b0f14] px-3 py-2 text-xs hover:border-emerald-500/40 border border-slate-800/80 transition"
              >
                <div className="truncate text-slate-200">
                  <span className="font-semibold text-white">{rel.romName}</span>{" "}
                  {rel.romVersion ?? ""} · <span className="text-emerald-300">{rel.deviceCodename}</span>
                </div>
                <span className="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] uppercase text-slate-300">
                  {rel.verificationStatus}
                </span>
              </a>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#121821] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Recently Added Sources</h2>
            <span className="text-xs text-slate-400">Latest {overview.recentSources?.length ?? 0}</span>
          </div>
          <div className="space-y-2">
            {(overview.recentSources ?? []).map((src) => (
              <div
                key={src.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-[#0b0f14] px-3 py-2 text-xs border border-slate-800/80"
              >
                <div className="truncate text-slate-200">
                  <span className="font-medium text-white">{src.name}</span>{" "}
                  <span className="text-slate-400">({src.type})</span>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] uppercase ${
                    src.isActive
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {src.isActive ? "Active" : "Inactive"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
      {actionError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          {actionError}
        </div>
      )}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        {[
          ["Pending Queue", overview.pendingQueue],
          ["Total Releases", overview.totalReleases],
          ["Devices", overview.totalDevices],
          ["Active Sources", overview.activeSources],
          ["Open Reports", overview.openReports],
          ["Submissions", overview.pendingSubmissions],
        ].map(([label, val]) => (
          <div key={String(label)} className="rounded-xl border border-slate-800 bg-[#121821] p-4">
            <div className="text-xs text-slate-400">{label}</div>
            <div className="text-2xl font-bold text-white mt-1">{val ?? 0}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {(["queue", "sources", "devices", "reports", "submissions", "logs"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wide transition cursor-pointer ${
              tab === t
                ? "bg-emerald-500 text-slate-950"
                : "bg-[#121821] text-slate-400 hover:text-white border border-slate-800"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === "queue" && (
        <div className="space-y-3">
          {releases.map((row) => (
            <div
              key={row.release.id}
              className="rounded-xl border border-slate-800 bg-[#121821] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 font-mono">
                    {row.release.verificationStatus}
                  </span>
                  <span className="text-slate-400">Confidence: {row.release.confidenceScore}%</span>
                  <span className="text-slate-400">• {row.deviceRom.officialStatus}</span>
                </div>
                <div className="font-bold text-white">
                  {row.romProject.name} {row.release.romVersion ?? ""} — {row.device.name} ({row.device.codename})
                </div>
                <div className="text-xs text-slate-400 break-all">
                  {row.release.downloadUrl || "No download URL"}
                </div>
                {row.release.verificationNotes && (
                  <div className="text-xs text-amber-300">{row.release.verificationNotes}</div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => updateReleaseStatus(row.release.id, "verified")}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" /> Verify &amp; Publish
                </button>
                <button
                  onClick={() => updateReleaseStatus(row.release.id, "rejected")}
                  className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" /> Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "sources" && (
        <div className="space-y-6">
          <form onSubmit={addSource} className="rounded-xl border border-slate-800 bg-[#121821] p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
            <select value={srcType} onChange={(e) => setSrcType(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0f14] border border-slate-800 text-xs text-white">
              <option value="ota_json">Official OTA JSON</option>
              <option value="github_repo">GitHub Repo</option>
              <option value="sourceforge">SourceForge RSS</option>
              <option value="xda">XDA</option>
              <option value="website">Website</option>
              <option value="telegram_channel">Telegram Channel (Secondary)</option>
              <option value="telegram_group">Telegram Group (Secondary)</option>
            </select>
            <input required placeholder="Source Name" value={srcName} onChange={(e) => setSrcName(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0f14] border border-slate-800 text-xs text-white" />
            <input required type="url" placeholder="URL" value={srcUrl} onChange={(e) => setSrcUrl(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0f14] border border-slate-800 text-xs text-white" />
            <input placeholder="@channel or owner/repo" value={srcExtId} onChange={(e) => setSrcExtId(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0f14] border border-slate-800 text-xs text-white" />
            <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Add Source
            </button>
          </form>

          <div className="space-y-2">
            {sources.map((s) => (
              <div key={s.id} className="rounded-xl border border-slate-800 bg-[#121821] p-4 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-bold text-white">{s.name} <span className="text-slate-400 font-normal">({s.type} • {s.discoveryMethod})</span></div>
                  <div className="text-slate-400">{s.url}</div>
                </div>
                <button
                  onClick={() => toggleSourceActive(s.id, s.isActive)}
                  className={`px-3 py-1.5 rounded-lg border cursor-pointer ${
                    s.isActive ? "bg-emerald-500/20 border-emerald-500/30 text-emerald-300" : "bg-slate-800 border-slate-700 text-slate-400"
                  }`}
                >
                  {s.isActive ? "Active" : "Paused / Discovered"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "devices" && (
        <div className="space-y-6">
          <form onSubmit={addDevice} className="rounded-xl border border-slate-800 bg-[#121821] p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
            <select value={devBrandId} onChange={(e) => setDevBrandId(Number(e.target.value))} className="px-3 py-2 rounded-lg bg-[#0b0f14] border border-slate-800 text-xs text-white">
              {brands.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <input required placeholder="Device Name (e.g. POCO X5 5G)" value={devName} onChange={(e) => setDevName(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0f14] border border-slate-800 text-xs text-white" />
            <input required placeholder="Codename (e.g. moonstone)" value={devCodename} onChange={(e) => setDevCodename(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0f14] border border-slate-800 text-xs text-white" />
            <input placeholder="Aliases (comma separated)" value={devAliases} onChange={(e) => setDevAliases(e.target.value)} className="px-3 py-2 rounded-lg bg-[#0b0f14] border border-slate-800 text-xs text-white" />
            <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-xs cursor-pointer">
              Add Device
            </button>
          </form>
          <div className="space-y-2">
            {devices.map((d) => (
              <div key={d.device.id} className="rounded-xl border border-slate-800 bg-[#121821] p-4 text-xs flex justify-between">
                <span className="font-bold text-white">{d.brandName} {d.device.name}</span>
                <span className="font-mono text-emerald-400">{d.device.codename}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "reports" && (
        <div className="space-y-2">
          {reports.map((r) => (
            <div key={r.id} className="rounded-xl border border-slate-800 bg-[#121821] p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-bold text-white">Release #{r.releaseId} — {r.reason}</div>
                <div className="text-slate-400">{r.reporterNote}</div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-amber-300 uppercase font-semibold">{r.status}</span>
                {r.status === "open" && (
                  <>
                    <button onClick={() => updateReportStatus(r.id, "resolved")} className="px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 cursor-pointer">Resolve</button>
                    <button onClick={() => updateReportStatus(r.id, "dismissed")} className="px-2.5 py-1 rounded bg-slate-800 text-slate-300 border border-slate-700 cursor-pointer">Dismiss</button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "submissions" && (
        <div className="space-y-2">
          {submissions.map((s) => (
            <div key={s.id} className="rounded-xl border border-slate-800 bg-[#121821] p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-bold text-white">{s.submissionType.toUpperCase()} — {s.deviceCodename} ({s.romName ?? "N/A"})</div>
                <div className="text-emerald-400 break-all">{s.url}</div>
                {s.notes && <div className="text-slate-400 mt-1">{s.notes}</div>}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-amber-300 uppercase font-semibold">{s.status}</span>
                {s.status !== "rejected" && (
                  <button
                    onClick={() => promoteSubmission(s.id)}
                    className="px-2.5 py-1 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 cursor-pointer"
                  >
                    Promote to Source
                  </button>
                )}
                {s.status === "pending" && (
                  <>
                    <button onClick={() => updateSubmissionStatus(s.id, "approved")} className="px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 cursor-pointer">Approve</button>
                    <button onClick={() => updateSubmissionStatus(s.id, "rejected")} className="px-2.5 py-1 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30 cursor-pointer">Reject</button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "logs" && (
        <div className="space-y-2">
          {logs.map((l) => (
            <div key={l.id} className="rounded-xl border border-slate-800 bg-[#121821] p-3 text-xs font-mono">
              <span className="text-emerald-400">[{l.runId}]</span>{" "}
              <span className="text-sky-400">[{l.stage}]</span>{" "}
              <span className="text-slate-200">{l.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
