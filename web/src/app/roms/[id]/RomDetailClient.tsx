"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import {
  Download,
  ShieldAlert,
  CheckCircle2,
  ExternalLink,
  Flag,
  History,
  Cpu,
  Terminal,
  Bug,
  Copy,
  Check,
  Layers,
  BookOpen,
} from "lucide-react";
import { ChangelogViewer } from "@/components/ChangelogViewer";
import { ScreenshotGallery } from "@/components/ScreenshotGallery";

interface ReleaseDetailData {
  release: {
    id: number;
    androidVersion: string | null;
    romVersion: string | null;
    buildDate: string | null;
    variant: string;
    downloadUrl: string | null;
    sha256: string | null;
    recoveryUrl: string | null;
    changelogUrl: string | null;
    firmwareReq: string | null;
    gappsReq: string | null;
    installNotes: string | null;
    changelog: string | null;
    knownBugs: string | null;
    kernelInfo: string | null;
    selinuxStatus: string | null;
    screenshots: string[];
    confidenceScore: number;
    verificationStatus: string;
    codenameStatus?: string;
    codenameNote?: string | null;
    linkCheckedAt?: string | null;
    linkStatus?: string;
    deadStrikes?: number;
    lastVerifiedAt: string | null;
  };
  deviceRom: {
    officialStatus: string;
    lifecycleStatus: string;
    supportedCodenames: string[];
  };
  device: { name: string; codename: string; preflash?: string[] };
  brand: { name: string };
  romProject: { name: string; description: string | null; websiteUrl: string | null };
  maintainer: { name: string; verified: boolean } | null;
  categories: { name: string; slug: string }[];
  allBuilds: {
    id: number;
    romVersion: string | null;
    buildDate: string | null;
    androidVersion: string | null;
    variant: string;
    downloadUrl: string | null;
  }[];
  sourceReferences: {
    id: number;
    postUrl: string | null;
    rawText: string | null;
    isDeleted: boolean;
    sourceName: string;
    sourceType: string;
  }[];
  history: { id: number; changeType: string; actor: string; createdAt: string }[];
  voteSummary?: {
    totalVotes: number;
    counts: Record<string, number> | null;
  };
  otherRomsForDevice?: {
    releaseId: number;
    romName: string;
    romVersion: string | null;
    androidVersion: string | null;
  }[];
  otherDevicesWithRom?: {
    releaseId: number;
    deviceName: string;
    codename: string;
    romVersion: string | null;
  }[];
}

export default function RomDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [data, setData] = useState<ReleaseDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [copiedSha, setCopiedSha] = useState(false);
  const [reportReason, setReportReason] = useState("broken_download_link");
  const [reportNote, setReportNote] = useState("");
  const [reportSent, setReportSent] = useState(false);
  const [reportError, setReportError] = useState("");
  const [voteFeedback, setVoteFeedback] = useState("");
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});

  const castVote = async (verdict: "boots" | "daily" | "bugs" | "bootloop") => {
    if (!data) return;
    setVoteFeedback("");
    try {
      const res = await fetch("/api/votes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ releaseId: data.release.id, verdict }),
      });
      const json = await res.json();
      if (!res.ok) {
        setVoteFeedback(json.error || "Could not record vote.");
        return;
      }
      setData({
        ...data,
        voteSummary: { totalVotes: json.totalVotes, counts: json.counts },
      });
      setVoteFeedback("Vote recorded!");
    } catch {
      setVoteFeedback("Network error while voting.");
    }
  };

  useEffect(() => {
    fetch(`/api/roms/${id}`)
      .then(async (r) => {
        if (r.status === 404) return null;
        if (!r.ok) throw new Error("Failed to load release details.");
        return r.json();
      })
      .then((d) => setData(d))
      .catch((err) => setFetchError(err instanceof Error ? err.message : "Failed to load release."))
      .finally(() => setLoading(false));
  }, [id]);

  const copySha = () => {
    if (!data?.release.sha256) return;
    navigator.clipboard.writeText(data.release.sha256);
    setCopiedSha(true);
    setTimeout(() => setCopiedSha(false), 2000);
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setReportError("");
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          releaseId: data.release.id,
          reason: reportReason,
          reporterNote: reportNote,
        }),
      });
      if (res.ok) {
        setReportSent(true);
        setReportNote("");
      } else {
        setReportError("Could not submit report. Please try again.");
      }
    } catch {
      setReportError("Network error while submitting report.");
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-32 rounded-xl border border-[var(--border)] bg-[var(--surface)] animate-pulse" />
        <div className="h-64 rounded-xl border border-[var(--border)] bg-[var(--surface)] animate-pulse" />
      </div>
    );
  }
  if (fetchError) return <div className="text-rose-400">{fetchError}</div>;
  if (!data) return <div className="text-rose-400">Release not found.</div>;

  const { release, deviceRom, device, brand, romProject, maintainer } = data;
  const isUnverified =
    deviceRom.officialStatus === "unknown" ||
    release.verificationStatus === "pending_review" ||
    !release.sha256;

  return (
    <div className="space-y-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400">
        <Link href="/" className="hover:text-emerald-400">Home</Link>
        <span>/</span>
        <Link href="/devices" className="hover:text-emerald-400">Devices</Link>
        <span>/</span>
        <Link href={`/devices/${device.codename}`} className="hover:text-emerald-400 font-mono">{device.codename}</Link>
        <span>/</span>
        <span className="text-slate-200 font-medium">{romProject.name}</span>
      </nav>

      {/* Header */}
      <div className="rounded-2xl border border-slate-800 bg-[#121821] p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`text-xs font-semibold uppercase px-2.5 py-1 rounded-full border ${
              deviceRom.officialStatus === "official"
                ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                : deviceRom.officialStatus === "unofficial"
                ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                : "bg-slate-700/40 text-slate-300 border-slate-600/40"
            }`}
          >
            {deviceRom.officialStatus}
          </span>
          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
            Android {release.androidVersion ?? "Unknown"}
          </span>
          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-800 text-slate-300">
            Variant: {release.variant}
          </span>
          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-800 text-slate-300">
            Status: {deviceRom.lifecycleStatus}
          </span>
          {romProject.websiteUrl && (
            <a
              href={romProject.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-emerald-300 flex items-center gap-1 transition"
            >
              Official Site <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        <h1 className="text-3xl font-bold text-white">
          {romProject.name} {release.romVersion ?? ""}
        </h1>
        <p className="text-slate-300 text-sm">
          For{" "}
          <Link href={`/devices/${device.codename}`} className="text-emerald-400 hover:underline font-medium">
            {device.name.toLowerCase().startsWith(brand.name.toLowerCase())
              ? device.name
              : `${brand.name} ${device.name}`}{" "}
            ({device.codename})
          </Link>
          {deviceRom.supportedCodenames?.length > 0 && (
            <span className="text-slate-400">
              {" "}
              • Supported codenames: {deviceRom.supportedCodenames.join(", ")}
            </span>
          )}
          {release.codenameStatus && (
            <span
              title={release.codenameNote ?? undefined}
              className={`ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                release.codenameStatus === "verified"
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                  : release.codenameStatus === "source_mapped"
                  ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
                  : release.codenameStatus === "conflict"
                  ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                  : "bg-amber-500/15 text-amber-300 border-amber-500/30"
              }`}
            >
              Codename: {release.codenameStatus}
            </span>
          )}
          {(release.linkCheckedAt || release.lastVerifiedAt) && (
            <span
              className={`ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                release.linkStatus === "dead"
                  ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                  : "bg-slate-800 text-slate-300 border-slate-700"
              }`}
            >
              {(() => {
                if (release.linkStatus === "dead") return "Link dead (2+ failed checks)";
                const ts = release.linkCheckedAt ?? release.lastVerifiedAt;
                const days = Math.max(0, Math.floor((Date.now() - new Date(ts!).getTime()) / 86400000));
                return days === 0 ? "Verified today" : `Verified ${days} day${days === 1 ? "" : "s"} ago`;
              })()}
            </span>
          )}
        </p>

        {isUnverified && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-200">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong>Safety &amp; Verification Notice:</strong> Always verify the original source announcement and SHA-256 checksum before flashing. Listing on ROMRadar does not guarantee build safety.
            </div>
          </div>
        )}
      </div>

      {/* Download & Metadata Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Downloads */}
          <div className="rounded-2xl border border-slate-800 bg-[#121821] p-6 space-y-4">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Download className="w-5 h-5 text-emerald-400" />
              Original Download Links
            </h2>
            <p className="text-xs text-slate-400">
              ROMRadar never mirrors or modifies ROM ZIPs. Links point directly to the maintainer&apos;s original host.
            </p>
            <div className="flex flex-wrap gap-3">
              {release.downloadUrl ? (
                <a
                  href={release.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition"
                >
                  <Download className="w-4 h-4" />
                  Download ROM
                </a>
              ) : (
                <span className="text-sm text-slate-400">Download link unavailable</span>
              )}
              {release.recoveryUrl && (
                <a
                  href={release.recoveryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium transition"
                >
                  Recovery Link
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
            {release.sha256 && (
              <div className="pt-2 flex items-center gap-2 flex-wrap text-xs">
                <span className="text-slate-400">SHA-256:</span>
                <code className="text-emerald-300 break-all bg-[#0b0f14] px-2 py-1 rounded border border-slate-800">
                  {release.sha256}
                </code>
                <button
                  onClick={copySha}
                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer"
                >
                  {copiedSha ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  {copiedSha ? "Copied" : "Copy"}
                </button>
              </div>
            )}
          </div>

          {/* Changelog & Install */}
          <div className="rounded-2xl border border-slate-800 bg-[#121821] p-6 space-y-4">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Terminal className="w-5 h-5 text-emerald-400" />
              Changelog &amp; Installation Notes
            </h2>
            {release.changelog ? (
              <ChangelogViewer text={release.changelog} />
            ) : (
              <p className="text-xs text-slate-400">No changelog provided in the original source.</p>
            )}
            {release.installNotes && (
              <div>
                <h3 className="text-xs font-semibold uppercase text-slate-400 mb-1">Installation Instructions</h3>
                <pre className="whitespace-pre-wrap text-sm text-slate-200 font-sans bg-[#0b0f14] p-4 rounded-xl border border-slate-800">
                  {release.installNotes}
                </pre>
              </div>
            )}
            {release.knownBugs && (
              <div>
                <h3 className="text-xs font-semibold uppercase text-amber-400 mb-1 flex items-center gap-1.5">
                  <Bug className="w-3.5 h-3.5" /> Known Bugs
                </h3>
                <p className="text-sm text-slate-300 whitespace-pre-wrap">{release.knownBugs}</p>
              </div>
            )}
          </div>

          {/* Screenshots Gallery */}
          <ScreenshotGallery
            screenshots={release.screenshots ?? []}
            romName={romProject.name}
          />

          {/* Release History / Older Builds */}
          {data.allBuilds && data.allBuilds.length > 1 && (
            <div className="rounded-2xl border border-slate-800 bg-[#121821] p-6 space-y-4">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Layers className="w-5 h-5 text-emerald-400" />
                Release History &amp; Older Builds ({data.allBuilds.length})
              </h2>
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {data.allBuilds.map((b, idx) => (
                  <div
                    key={b.id}
                    className={`flex items-center justify-between p-3 rounded-xl border text-xs ${
                      b.id === release.id
                        ? "bg-emerald-500/10 border-emerald-500/40"
                        : "bg-[#0b0f14] border-slate-800"
                    }`}
                  >
                    <div className="flex items-center flex-wrap gap-2">
                      <Link href={`/roms/${b.id}`} className="font-semibold text-white hover:text-emerald-400">
                        {romProject.name} {b.romVersion ?? ""}
                      </Link>
                      {idx === 0 && (
                        <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          Latest
                        </span>
                      )}
                      <span className="text-slate-400">
                        Android {b.androidVersion ?? "?"} • {b.buildDate ?? "Date unknown"} • {b.variant}
                      </span>
                    </div>
                    {b.downloadUrl && (
                      <a
                        href={b.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-400 hover:underline flex items-center gap-1"
                      >
                        ZIP <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Source References & Audit History */}
          <div className="rounded-2xl border border-slate-800 bg-[#121821] p-6 space-y-4">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <History className="w-5 h-5 text-emerald-400" />
              Original Sources &amp; Verification Log
            </h2>
            <div className="space-y-3 text-sm">
              {data.sourceReferences.map((ref) => (
                <div key={ref.id} className="p-3 rounded-xl bg-[#0b0f14] border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-medium text-white">{ref.sourceName}</span>
                      <span className="ml-2 text-xs text-slate-500">({ref.sourceType})</span>
                      {ref.isDeleted && (
                        <span className="ml-2 text-xs text-rose-400">[Original post deleted]</span>
                      )}
                    </div>
                    {ref.postUrl && (
                      <a
                        href={ref.postUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-400 text-xs hover:underline flex items-center gap-1"
                      >
                        View Original Post <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  {ref.rawText && (
                    <details className="text-xs text-slate-400">
                      <summary className="cursor-pointer hover:text-slate-200">
                        Show original announcement text
                      </summary>
                      <pre className="mt-2 whitespace-pre-wrap font-sans text-slate-300 bg-[#121821] p-3 rounded-lg border border-slate-800">
                        {ref.rawText}
                      </pre>
                    </details>
                  )}
                </div>
              ))}
            </div>
            {data.history && data.history.length > 0 && (
              <div className="pt-3 border-t border-slate-800 space-y-1.5">
                <div className="text-xs font-semibold uppercase text-slate-400">Audit Events</div>
                {data.history.map((h) => (
                  <div key={h.id} className="text-xs text-slate-400 flex justify-between">
                    <span>
                      <code className="text-emerald-300">{h.changeType}</code> by {h.actor}
                    </span>
                    <span>{new Date(h.createdAt).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-800 bg-[#121821] p-6 space-y-3 text-sm">
            <h2 className="font-bold text-white">Community Build Verdict</h2>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {(
                [
                  ["boots", "Boots"],
                  ["daily", "Daily Driver"],
                  ["bugs", "Has Bugs"],
                  ["bootloop", "Bootloop"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => castVote(key)}
                  className="px-2.5 py-2 rounded-lg bg-[#0b0f14] hover:border-emerald-500/40 border border-slate-800 text-slate-200 flex items-center justify-between cursor-pointer transition"
                >
                  <span>{label}</span>
                  {data.voteSummary?.counts && (
                    <span className="text-emerald-400 font-semibold">
                      {data.voteSummary.counts[key] ?? 0}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">
              {data.voteSummary?.counts
                ? `Total community votes: ${data.voteSummary.totalVotes}`
                : `Counts appear once at least 3 votes are cast (${data.voteSummary?.totalVotes ?? 0}/3).`}
            </p>
            {voteFeedback && <p className="text-[11px] text-emerald-400">{voteFeedback}</p>}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#121821] p-6 space-y-3 text-sm">
            <h2 className="font-bold text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-emerald-400" />
              Build Specifications
            </h2>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-slate-400">Build Date</span><span>{release.buildDate ?? "Unknown"}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Maintainer</span><span>{maintainer?.name ?? "Unknown"}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Firmware</span><span className="text-right max-w-[160px]">{release.firmwareReq ?? "Check original source"}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">GApps</span><span className="text-right max-w-[160px]">{release.gappsReq ?? (release.variant === "gapps" ? "Included" : release.variant === "vanilla" ? "Not included (flash MindTheGapps if needed)" : "Check source")}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Kernel</span><span className="text-right max-w-[160px]">{release.kernelInfo ?? "Unknown"}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">SELinux</span><span>{release.selinuxStatus ?? "Unknown"}</span></div>
              <div className="flex justify-between">
                <span className="text-slate-400">Confidence</span>
                <span className="flex items-center gap-1 text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {release.confidenceScore}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Last Verified</span>
                <span>{release.lastVerifiedAt ? new Date(release.lastVerifiedAt).toLocaleDateString() : "Unknown"}</span>
              </div>
            </div>
          </div>

          {/* Beginner Flashing Checklist */}
          <div className="rounded-2xl border border-slate-800 bg-[#121821] p-6 space-y-2.5 text-xs text-slate-300">
            <h2 className="font-bold text-white text-sm flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-400" />
              Before You Flash (Checklist)
            </h2>
            {device.preflash && device.preflash.length > 0 ? (
              <div className="space-y-2">
                {device.preflash.map((step, idx) => (
                  <label
                    key={idx}
                    className="flex items-start gap-2.5 text-slate-300 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(checkedSteps[idx])}
                      onChange={(e) =>
                        setCheckedSteps((prev) => ({
                          ...prev,
                          [idx]: e.target.checked,
                        }))
                      }
                      className="mt-0.5 rounded border-slate-700 bg-[#0b0f14] text-emerald-500"
                    />
                    <span className={checkedSteps[idx] ? "line-through text-slate-500" : ""}>
                      {step}
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-amber-300/90">
                Unverified — follow the maintainer&apos;s instructions in the original announcement.
              </p>
            )}
            <div className="pt-2 border-t border-slate-800 flex flex-wrap gap-2 text-[11px]">
              <Link href="/guides/unlock-bootloader" className="text-[var(--accent-text)] hover:underline">Unlock Bootloader</Link>
              <span>•</span>
              <Link href="/guides/install-recovery" className="text-[var(--accent-text)] hover:underline">Recovery</Link>
              <span>•</span>
              <Link href="/guides/flash-a-rom" className="text-[var(--accent-text)] hover:underline">Flash a ROM</Link>
              <span>•</span>
              <Link href="/guides/gapps" className="text-[var(--accent-text)] hover:underline">GApps</Link>
            </div>
          </div>

          {/* Report Broken Link */}
          <div className="rounded-2xl border border-slate-800 bg-[#121821] p-6 space-y-3">
            <h2 className="font-bold text-white text-sm flex items-center gap-2">
              <Flag className="w-4 h-4 text-rose-400" />
              Report Issue or Broken Link
            </h2>
            {reportSent ? (
              <p className="text-xs text-emerald-400">Thank you! Your report was sent to the admin queue.</p>
            ) : (
              <form onSubmit={submitReport} className="space-y-3">
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#0b0f14] border border-slate-800 text-xs text-slate-200"
                >
                  <option value="broken_download_link">Broken Download Link</option>
                  <option value="wrong_device_codename">Wrong Device Codename</option>
                  <option value="fake_official_claim">Misleading Official Claim</option>
                  <option value="malware_suspicion">Suspicious File / Link</option>
                  <option value="other">Other</option>
                </select>
                <textarea
                  value={reportNote}
                  onChange={(e) => setReportNote(e.target.value)}
                  placeholder="Optional details..."
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl bg-[#0b0f14] border border-slate-800 text-xs text-white"
                />
                {reportError && <p className="text-xs text-rose-400">{reportError}</p>}
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-rose-300 text-xs font-semibold transition cursor-pointer"
                >
                  Submit Report
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Retention Blocks */}
      {((data.otherRomsForDevice?.length ?? 0) > 0 || (data.otherDevicesWithRom?.length ?? 0) > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
          {(data.otherRomsForDevice?.length ?? 0) > 0 && (
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
              <h2 className="text-base font-bold text-[var(--text)]">
                Other ROMs for {device.name}
              </h2>
              <div className="space-y-2">
                {data.otherRomsForDevice!.map((r) => (
                  <Link
                    key={r.releaseId}
                    href={`/roms/${r.releaseId}`}
                    className="min-h-[44px] flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs hover:border-[var(--accent)] transition-colors"
                  >
                    <span className="font-semibold text-[var(--text)]">
                      {r.romName} {r.romVersion ?? ""}
                    </span>
                    <span className="text-[var(--text-muted)]">
                      Android {r.androidVersion ?? "?"}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {(data.otherDevicesWithRom?.length ?? 0) > 0 && (
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
              <h2 className="text-base font-bold text-[var(--text)]">
                Other devices with {romProject.name}
              </h2>
              <div className="space-y-2">
                {data.otherDevicesWithRom!.map((d) => (
                  <Link
                    key={d.releaseId}
                    href={`/devices/${d.codename}`}
                    className="min-h-[44px] flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2 text-xs hover:border-[var(--accent)] transition-colors"
                  >
                    <span className="font-semibold text-[var(--text)]">
                      {d.deviceName} ({d.codename})
                    </span>
                    <span className="text-[var(--accent-text)]">
                      {d.romVersion ?? "Latest"} →
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
