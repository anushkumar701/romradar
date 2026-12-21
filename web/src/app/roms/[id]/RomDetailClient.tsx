"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import {
  Download,
  ShieldAlert,
  CheckCircle2,
  Flag,
  Copy,
  Check,
  AlertTriangle,
  Radio,
  Globe,
  Github,
  Send,
  HardDrive,
} from "lucide-react";
import dynamic from "next/dynamic";
import { ScreenshotGallery } from "@/components/ScreenshotGallery";
import { TurnstileWidget } from "@/components/TurnstileWidget";

const MarkdownChangelog = dynamic(
  () => import("@/components/MarkdownChangelog").then((m) => m.MarkdownChangelog),
  { ssr: false }
);

interface ReleaseDetailData {
  release: {
    id: number;
    androidVersion: string | null;
    romVersion: string | null;
    buildDate: string | null;
    variant: string;
    downloadUrl: string | null;
    sha256: string | null;
    fileSize?: number | string | null;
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
    screenshotSourceUrl?: string | null;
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
  romProject: {
    name: string;
    slug?: string;
    description: string | null;
    websiteUrl: string | null;
  };
  maintainer: { name: string; verified: boolean } | null;
  categories: { name: string; slug: string }[];
  allBuilds: {
    id: number;
    romVersion: string | null;
    buildDate: string | null;
    androidVersion: string | null;
    variant: string;
    downloadUrl: string | null;
    verificationStatus?: string;
  }[];
  sourceReferences: {
    id: number;
    postUrl: string | null;
    rawText: string | null;
    isDeleted: boolean;
    fetchedAt?: string | null;
    sourceName: string;
    sourceType: string;
    sourceUrl?: string | null;
    sourceLastCheckedAt?: string | null;
  }[];
  history: { id: number; changeType: string; actor: string; createdAt: string }[];
  openReportsCount?: number;
  romMedia?: string[];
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

function formatDateAbs(dateStr: string | null | undefined): string {
  if (!dateStr) return "Not provided by the maintainer";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatAgo(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  const days = Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
  if (days === 0) return "today";
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
}

function hostLabel(url: string | null | undefined): string {
  if (!url) return "Source";
  try {
    const h = new URL(url).hostname.toLowerCase();
    if (h.includes("sourceforge.net")) return "SourceForge";
    if (h.includes("github.com")) return "GitHub";
    if (h === "t.me" || h.endsWith(".t.me")) return "Telegram";
    if (h.includes("pixeldrain.com")) return "PixelDrain";
    if (h.includes("drive.google.com")) return "Google Drive";
    if (h.includes("mediafire.com")) return "MediaFire";
    if (h.includes("lineageos.org")) return "LineageOS";
    if (h.includes("grapheneos.org")) return "GrapheneOS";
    return h.replace(/^www\./, "");
  } catch {
    return "External link";
  }
}

function formatFileSize(bytes: number | string | null | undefined): string {
  if (bytes === null || bytes === undefined || bytes === "") {
    return "Not provided by the maintainer";
  }
  const num = typeof bytes === "string" ? Number(bytes) : bytes;
  if (!Number.isFinite(num) || num <= 0) {
    return typeof bytes === "string" ? bytes : "Not provided by the maintainer";
  }
  const gb = num / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = num / (1024 * 1024);
  return `${mb.toFixed(0)} MB`;
}

function sourceTypeLabel(type: string): { label: string; Icon: typeof Globe } {
  switch (type) {
    case "telegram_channel":
    case "telegram_group":
      return { label: "Telegram channel", Icon: Send };
    case "ota_json":
      return { label: "Official OTA", Icon: Radio };
    case "github_repo":
      return { label: "GitHub release", Icon: Github };
    case "sourceforge":
      return { label: "SourceForge", Icon: HardDrive };
    default:
      return { label: "Website", Icon: Globe };
  }
}

export default function RomDetailClient({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [data, setData] = useState<ReleaseDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [copiedSha, setCopiedSha] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("broken_download_link");
  const [reportNote, setReportNote] = useState("");
  const [reportMsg, setReportMsg] = useState("");
  const [reportToken, setReportToken] = useState("");

  const [ssOpen, setSsOpen] = useState(false);
  const [ssUrl, setSsUrl] = useState("");
  const [ssMsg, setSsMsg] = useState("");
  const [ssToken, setSsToken] = useState("");

  useEffect(() => {
    fetch(`/api/roms/${id}`)
      .then((r) => {
        if (!r.ok) throw new Error("Release not found");
        return r.json();
      })
      .then(setData)
      .catch((e) => setFetchError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  async function submitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setReportMsg("Checking link and submitting…");
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        releaseId: data.release.id,
        reason: reportReason,
        reporterNote: reportNote,
        turnstileToken: reportToken || undefined,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setReportMsg(
        d.linkCheck
          ? `Report recorded (${d.report?.status || "open"}): ${d.linkCheck}`
          : "Report submitted. Thank you."
      );
      setReportNote("");
    } else {
      setReportMsg(d.error || "Could not submit report.");
    }
  }

  async function submitScreenshots(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setSsMsg("Submitting…");
    const res = await fetch("/api/submissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        submissionType: "screenshots",
        deviceCodename: data.device.codename,
        romName: data.romProject.name,
        url: ssUrl,
        notes: `Suggested for release #${data.release.id}`,
        turnstileToken: ssToken || undefined,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setSsMsg("Submitted for review. Thank you!");
      setSsUrl("");
    } else {
      setSsMsg(d.error || "Could not submit screenshot link.");
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-32 rounded-xl border border-[var(--border)] bg-[var(--surface)] animate-pulse" />
        <div className="h-64 rounded-xl border border-[var(--border)] bg-[var(--surface)] animate-pulse" />
      </div>
    );
  }

  if (fetchError || !data) {
    return (
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-3">
        <p className="text-base font-semibold text-[var(--text)]">
          {fetchError || "Release not found"}
        </p>
        <Link
          href="/devices"
          className="inline-flex min-h-[44px] items-center rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-white"
        >
          Browse devices
        </Link>
      </div>
    );
  }

  const { release, device, romProject, deviceRom, maintainer, sourceReferences } = data;
  const primaryRef = sourceReferences[0] ?? null;
  const secondaryRefs = sourceReferences.slice(1);
  const buildAgo = formatAgo(release.buildDate);
  const checkedAgo = formatAgo(release.linkCheckedAt);

  const releaseScreenshots =
    release.screenshots && release.screenshots.length > 0
      ? release.screenshots
      : data.romMedia || [];
  const isRomFallback =
    (!release.screenshots || release.screenshots.length === 0) &&
    (data.romMedia?.length ?? 0) > 0;

  const missingText = "Not provided by the maintainer";
  const preflashMissing = "Not specified, check the maintainer's post";

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <nav className="text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-1.5">
        <Link href="/" className="hover:text-[var(--text)]">
          Home
        </Link>
        <span>/</span>
        <Link
          href={`/devices/${device.codename}`}
          className="hover:text-[var(--text)]"
        >
          {device.name} ({device.codename})
        </Link>
        <span>/</span>
        <span className="text-[var(--text)] font-medium">{romProject.name}</span>
      </nav>

      {/* Header & Action Buttons (I.2) */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
                  deviceRom.officialStatus === "official"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                    : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]"
                }`}
              >
                {deviceRom.officialStatus === "official"
                  ? "Official"
                  : "Unofficial"}
              </span>
              {release.androidVersion && (
                <span className="rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-0.5 text-xs font-semibold text-[var(--text)]">
                  Android {release.androidVersion}
                </span>
              )}
              <span className="rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-0.5 text-xs font-mono text-[var(--text-muted)]">
                {device.codename}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)]">
              {romProject.name} {release.romVersion || ""}
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              For {device.name} ({device.codename})
            </p>
          </div>

          <button
            type="button"
            onClick={() => setReportOpen(!reportOpen)}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            <Flag className="w-4 h-4" />
            Report a problem
          </button>
        </div>

        {/* Action buttons with destination host labels (I.2) */}
        <div className="flex flex-wrap gap-3">
          {release.downloadUrl && (
            <a
              href={release.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={release.downloadUrl}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-sm font-semibold text-white hover:opacity-90"
            >
              <Download className="w-4 h-4" />
              Download · {hostLabel(release.downloadUrl)}
            </a>
          )}
          {release.recoveryUrl && (
            <a
              href={release.recoveryUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={release.recoveryUrl}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 text-sm font-semibold text-[var(--text)] hover:border-[var(--accent)]"
            >
              Recovery image · {hostLabel(release.recoveryUrl)}
            </a>
          )}
          {release.changelogUrl && (
            <a
              href={release.changelogUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={release.changelogUrl}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 text-sm font-semibold text-[var(--text)] hover:border-[var(--accent)]"
            >
              Changelog · {hostLabel(release.changelogUrl)}
            </a>
          )}
          {primaryRef?.postUrl && (
            <a
              href={primaryRef.postUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={primaryRef.postUrl}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 text-sm font-semibold text-[var(--text)] hover:border-[var(--accent)]"
            >
              Source post · {hostLabel(primaryRef.postUrl)}
            </a>
          )}
        </div>

        {/* Report a problem inline form (I.8) */}
        {reportOpen && (
          <form
            onSubmit={submitReport}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 space-y-3"
          >
            <div className="text-sm font-semibold text-[var(--text)]">
              Report an issue with this build
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                aria-label="Report reason"
                className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)]"
              >
                <option value="broken_download_link">Link broken</option>
                <option value="wrong_device_codename">Wrong device</option>
                <option value="other">Wrong info</option>
              </select>
              <input
                type="text"
                value={reportNote}
                onChange={(e) => setReportNote(e.target.value)}
                placeholder="Optional note (e.g. 404 on SourceForge)"
                className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)]"
              />
            </div>
            <TurnstileWidget onToken={setReportToken} />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-white cursor-pointer"
              >
                Submit report
              </button>
              {reportMsg && (
                <span className="text-xs text-[var(--text-muted)]">
                  {reportMsg}
                </span>
              )}
            </div>
          </form>
        )}
      </section>

      {/* At a glance (I.1) */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-[var(--text)]">At a glance</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <div>
            <dt className="text-xs text-[var(--text-muted)]">ROM</dt>
            <dd className="font-semibold text-[var(--text)] mt-0.5">
              {romProject.name}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Device</dt>
            <dd className="font-semibold text-[var(--text)] mt-0.5">
              {device.name} ({device.codename})
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Android version</dt>
            <dd className="font-semibold text-[var(--text)] mt-0.5">
              {release.androidVersion ? `Android ${release.androidVersion}` : missingText}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">ROM version</dt>
            <dd className="font-semibold text-[var(--text)] mt-0.5">
              {release.romVersion || missingText}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Build date</dt>
            <dd className="font-semibold text-[var(--text)] mt-0.5">
              {release.buildDate
                ? `${formatDateAbs(release.buildDate)}${buildAgo ? ` (${buildAgo})` : ""}`
                : missingText}
            </dd>
          </div>
          <div>
            <dt
              className="text-xs text-[var(--text-muted)] underline decoration-dotted cursor-help"
              title="Vanilla has no Google apps pre-installed; GApps includes Play Store and Google services."
            >
              Variant
            </dt>
            <dd className="font-semibold text-[var(--text)] mt-0.5 capitalize">
              {release.variant && release.variant !== "unknown"
                ? release.variant
                : missingText}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Support status</dt>
            <dd className="font-semibold text-[var(--text)] mt-0.5 capitalize">
              {deviceRom.officialStatus === "official" ? "Official" : "Unofficial"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Maintainer</dt>
            <dd className="font-semibold text-[var(--text)] mt-0.5">
              {maintainer?.name || missingText}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">File size</dt>
            <dd className="font-semibold text-[var(--text)] mt-0.5">
              {formatFileSize(release.fileSize)}
            </dd>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <dt className="text-xs text-[var(--text-muted)]">SHA256</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-2">
              {release.sha256 ? (
                <>
                  <code className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-mono text-[var(--text)] break-all">
                    {release.sha256}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(release.sha256 || "");
                      setCopiedSha(true);
                      setTimeout(() => setCopiedSha(false), 2000);
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    {copiedSha ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </>
              ) : (
                <span className="text-sm font-semibold text-[var(--text)]">
                  {missingText}
                </span>
              )}
            </dd>
          </div>
        </dl>
      </section>

      {/* Trust and verification (I.5) */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-bold text-[var(--text)]">
          Trust and verification
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div
            className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5"
            title="We check that the device codename appears in the download link, filename, or maintainer post."
          >
            <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
              <CheckCircle2 className="w-4 h-4 text-[var(--accent)]" />
              Codename check
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {release.codenameNote ||
                `Codename ${device.codename} checked (${release.codenameStatus || "verified"}).`}
            </p>
          </div>
          <div
            className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5"
            title="Links are checked automatically on a rotating schedule."
          >
            <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
              <CheckCircle2 className="w-4 h-4 text-[var(--accent)]" />
              Link status
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {release.linkStatus === "dead"
                ? "Download link appears broken"
                : checkedAgo
                  ? `Download link verified ${checkedAgo}`
                  : "Pending scheduled link check"}
            </p>
          </div>
          <div
            className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5"
            title="Shows whether users have an open broken-link or mismatch report on this build."
          >
            <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
              {(data.openReportsCount ?? 0) > 0 ? (
                <AlertTriangle className="w-4 h-4 text-amber-500" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[var(--accent)]" />
              )}
              Community reports
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {(data.openReportsCount ?? 0) > 0
                ? "Reported broken (under review)"
                : "No open reports"}
            </p>
          </div>
        </div>
      </section>

      {/* Changelog */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-bold text-[var(--text)]">Changelog</h2>
        <MarkdownChangelog
          content={release.changelog}
          sourceUrl={primaryRef?.postUrl || release.changelogUrl}
        />
      </section>

      {/* Screenshots + Suggest screenshots (H.7, H.8) */}
      <section className="space-y-3">
        <ScreenshotGallery
          screenshots={releaseScreenshots}
          romName={romProject.name}
          releaseId={release.id}
          sourceUrl={release.screenshotSourceUrl || primaryRef?.postUrl}
          isRomFallback={isRomFallback}
        />
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setSsOpen(!ssOpen)}
            className="min-h-[44px] text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
          >
            {ssOpen ? "Close screenshot form" : "Suggest screenshots"}
          </button>
        </div>
        {ssOpen && (
          <form
            onSubmit={submitScreenshots}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
          >
            <p className="text-xs text-[var(--text-muted)]">
              Paste an HTTPS link to screenshots (telegra.ph, t.me, GitHub, Postimages, imgbb, or Google Drive). No file uploads.
            </p>
            <TurnstileWidget onToken={setSsToken} />
            <div className="flex flex-wrap gap-2">
              <input
                type="url"
                required
                value={ssUrl}
                onChange={(e) => setSsUrl(e.target.value)}
                placeholder="https://telegra.ph/..."
                className="min-h-[44px] flex-1 min-w-[220px] rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 text-sm text-[var(--text)]"
              />
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-white cursor-pointer"
              >
                Submit link
              </button>
            </div>
            {ssMsg && <p className="text-xs text-[var(--text-muted)]">{ssMsg}</p>}
          </form>
        )}
      </section>

      {/* Before you flash (I.4) */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[var(--text)]">
            Before you flash
          </h2>
          <div className="flex flex-wrap gap-3 text-xs">
            <Link
              href="/guides/unlock-bootloader"
              className="text-[var(--accent-text)] hover:underline"
            >
              Unlock bootloader
            </Link>
            <Link
              href="/guides/install-recovery"
              className="text-[var(--accent-text)] hover:underline"
            >
              Install recovery
            </Link>
            <Link
              href="/guides/flash-a-rom"
              className="text-[var(--accent-text)] hover:underline"
            >
              Flash a ROM
            </Link>
            <Link
              href="/guides/gapps"
              className="text-[var(--accent-text)] hover:underline"
            >
              GApps guide
            </Link>
          </div>
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-[var(--text)] flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <span>
            Flashing a custom ROM wipes your data and can brick your device if done incorrectly. Always back up your files first and follow the maintainer&apos;s instructions.
          </span>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <dt
              className="text-xs text-[var(--text-muted)] underline decoration-dotted cursor-help"
              title="Base vendor/modem software version required before flashing this ROM."
            >
              Required firmware
            </dt>
            <dd className="mt-0.5 text-[var(--text)]">
              {release.firmwareReq || preflashMissing}
            </dd>
          </div>
          <div>
            <dt
              className="text-xs text-[var(--text-muted)] underline decoration-dotted cursor-help"
              title="Whether Google Apps must be flashed separately after the ROM."
            >
              GApps requirement
            </dt>
            <dd className="mt-0.5 text-[var(--text)]">
              {release.gappsReq || preflashMissing}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Install notes</dt>
            <dd className="mt-0.5 text-[var(--text)]">
              {release.installNotes || preflashMissing}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Known bugs</dt>
            <dd className="mt-0.5 text-[var(--text)]">
              {release.knownBugs || preflashMissing}
            </dd>
          </div>
        </dl>
      </section>

      {/* Where this came from (I.3) */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-[var(--text)]">
          Where this came from
        </h2>
        {sourceReferences.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            No source reference recorded.
          </p>
        ) : (
          <div className="space-y-3">
            {primaryRef && (() => {
              const { label, Icon } = sourceTypeLabel(primaryRef.sourceType);
              return (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Icon className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
                    <div className="text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[var(--text)]">
                          {primaryRef.sourceName}
                        </span>
                        <span className="rounded-full border border-[var(--border)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
                          {label} · Primary
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-1">
                        Posted: {formatDateAbs(primaryRef.fetchedAt)} · Last checked:{" "}
                        {formatDateAbs(primaryRef.sourceLastCheckedAt)}
                      </p>
                    </div>
                  </div>
                  {(primaryRef.postUrl || primaryRef.sourceUrl) && (
                    <a
                      href={primaryRef.postUrl || primaryRef.sourceUrl || "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] inline-flex items-center text-xs font-semibold text-[var(--accent-text)] hover:underline"
                    >
                      View original post ↗
                    </a>
                  )}
                </div>
              );
            })()}

            {secondaryRefs.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--text-muted)]">
                  Also confirmed by
                </div>
                {secondaryRefs.map((ref) => {
                  const { label, Icon } = sourceTypeLabel(ref.sourceType);
                  return (
                    <div
                      key={ref.id}
                      className="rounded-xl border border-[var(--border)] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <Icon className="w-4 h-4 text-[var(--text-muted)]" />
                        <span className="font-medium text-[var(--text)]">
                          {ref.sourceName}
                        </span>
                        <span className="text-[var(--text-muted)]">({label})</span>
                      </div>
                      {(ref.postUrl || ref.sourceUrl) && (
                        <a
                          href={ref.postUrl || ref.sourceUrl || "#"}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--accent-text)] hover:underline"
                        >
                          View original post ↗
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Release history table (I.7) */}
      {data.allBuilds.length > 0 && (
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-3">
          <h2 className="text-base font-bold text-[var(--text)]">
            Release history
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs text-[var(--text-muted)]">
                  <th className="py-2 pr-4 font-semibold">Date</th>
                  <th className="py-2 pr-4 font-semibold">ROM version</th>
                  <th className="py-2 pr-4 font-semibold">What changed</th>
                  <th className="py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.allBuilds.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2.5 pr-4 text-[var(--text-muted)] whitespace-nowrap">
                      {formatDateAbs(b.buildDate)}
                    </td>
                    <td className="py-2.5 pr-4 font-medium text-[var(--text)]">
                      {b.romVersion || "—"}
                    </td>
                    <td className="py-2.5 pr-4">
                      <Link
                        href={`/roms/${b.id}`}
                        className="text-[var(--accent-text)] hover:underline"
                      >
                        {b.id === release.id ? "Current build" : "View build"}
                      </Link>
                    </td>
                    <td className="py-2.5 text-xs text-[var(--text-muted)] capitalize">
                      {b.verificationStatus === "verified" ||
                      b.verificationStatus === "auto_published"
                        ? "Published"
                        : b.verificationStatus || "Published"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Retention blocks */}
      {((data.otherRomsForDevice?.length ?? 0) > 0 ||
        (data.otherDevicesWithRom?.length ?? 0) > 0) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(data.otherRomsForDevice?.length ?? 0) > 0 && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
              <h2 className="text-sm font-bold text-[var(--text)]">
                Other ROMs for {device.name}
              </h2>
              <div className="flex flex-wrap gap-2">
                {data.otherRomsForDevice!.map((r) => (
                  <Link
                    key={r.releaseId}
                    href={`/roms/${r.releaseId}`}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
                  >
                    {r.romName} {r.romVersion || ""}
                  </Link>
                ))}
              </div>
            </div>
          )}
          {(data.otherDevicesWithRom?.length ?? 0) > 0 && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
              <h2 className="text-sm font-bold text-[var(--text)]">
                Other devices with {romProject.name}
              </h2>
              <div className="flex flex-wrap gap-2">
                {data.otherDevicesWithRom!.map((d) => (
                  <Link
                    key={d.releaseId}
                    href={`/roms/${d.releaseId}`}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
                  >
                    {d.deviceName} ({d.codename})
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
