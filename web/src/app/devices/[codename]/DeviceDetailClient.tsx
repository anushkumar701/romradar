"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Bookmark,
  Cpu,
  Download,
  ExternalLink,
  History,
  Monitor,
  Rss,
  ShieldCheck,
} from "lucide-react";
import { isBookmarked, toggleBookmark } from "@/lib/bookmarks";
import { MarkdownChangelog } from "@/components/MarkdownChangelog";
import { ScreenshotGallery } from "@/components/ScreenshotGallery";

interface DeviceMeta {
  name: string;
  codename: string;
  aliases: string[];
  unifiedGroupId: string | null;
  soc: string | null;
  displayInfo: string | null;
  brandName: string;
}

interface DeviceReleaseItem {
  releaseId: number;
  romProjectId: number;
  romName: string;
  romSlug: string;
  deviceName: string;
  deviceCodename: string;
  brandName: string;
  androidVersion: string | null;
  romVersion: string | null;
  buildDate: string | null;
  variant: string;
  downloadUrl: string | null;
  recoveryUrl: string | null;
  changelogUrl: string | null;
  changelog: string | null;
  screenshots?: string[];
  officialStatus: string;
  lifecycleStatus: string;
  verificationStatus: string;
  lastVerifiedAt: string | null;
  isLatest: boolean;
}

export default function DeviceDetailClient({
  params,
}: {
  params: Promise<{ codename: string }>;
}) {
  const { codename } = use(params);
  const [deviceMeta, setDeviceMeta] = useState<DeviceMeta | null>(null);
  const [allReleases, setAllReleases] = useState<DeviceReleaseItem[]>([]);
  const [unavailableRoms, setUnavailableRoms] = useState<
    { id: number; name: string; slug: string; reason: string }[]
  >([]);
  const [notFoundRoms, setNotFoundRoms] = useState<
    { id: number; name: string; slug: string; websiteUrl: string | null }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [androidFilter, setAndroidFilter] = useState("");
  const [officialFilter, setOfficialFilter] = useState("");
  const [savedMap, setSavedMap] = useState<Record<number, boolean>>({});

  useEffect(() => {
    fetch(`/api/devices?q=${encodeURIComponent(codename)}&includeUnavailable=true`)
      .then((r) => r.json())
      .then((d) => {
        const match = (d.devices ?? []).find(
          (x: DeviceMeta) =>
            x.codename.toLowerCase() === codename.toLowerCase() ||
            (x.aliases ?? []).some((a) => a.toLowerCase() === codename.toLowerCase())
        );
        if (match) setDeviceMeta(match);
        setUnavailableRoms(d.unavailableRoms ?? []);
        setNotFoundRoms(d.notFoundRoms ?? []);
      })
      .catch(() => {});
  }, [codename]);

  useEffect(() => {
    const p = new URLSearchParams({ codename, includeOld: "true" });
    if (androidFilter) p.set("android", androidFilter);
    if (officialFilter) p.set("official", officialFilter);

    setLoading(true);
    fetch(`/api/roms?${p.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        const list: DeviceReleaseItem[] = d.releases ?? [];
        setAllReleases(list);
        const map: Record<number, boolean> = {};
        for (const item of list) {
          map[item.releaseId] = isBookmarked(item.releaseId);
        }
        setSavedMap(map);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [codename, androidFilter, officialFilter]);

  const groupedRoms = useMemo(() => {
    const groups = new Map<
      string,
      { slug: string; name: string; latest: DeviceReleaseItem; older: DeviceReleaseItem[] }
    >();
    for (const rel of allReleases) {
      const existing = groups.get(rel.romSlug);
      if (!existing) {
        groups.set(rel.romSlug, {
          slug: rel.romSlug,
          name: rel.romName,
          latest: rel,
          older: [],
        });
      } else {
        existing.older.push(rel);
      }
    }
    return Array.from(groups.values());
  }, [allReleases]);

  const lastCheckedDays = useMemo(() => {
    const timestamps = allReleases
      .map((r) => r.lastVerifiedAt)
      .filter(Boolean)
      .map((ts) => new Date(ts!).getTime());
    if (timestamps.length === 0) return null;
    const newest = Math.max(...timestamps);
    return Math.max(0, Math.floor((Date.now() - newest) / 86400000));
  }, [allReleases]);

  const handleBookmark = (item: DeviceReleaseItem) => {
    const next = toggleBookmark({
      releaseId: item.releaseId,
      romName: item.romName,
      deviceName: item.deviceName,
      deviceCodename: item.deviceCodename,
      androidVersion: item.androidVersion,
      romVersion: item.romVersion,
      officialStatus: item.officialStatus,
      savedAt: new Date().toISOString(),
    });
    setSavedMap((prev) => ({ ...prev, [item.releaseId]: next }));
  };

  return (
    <div className="space-y-6">
      {/* Device Header */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text)]">
                {deviceMeta
                  ? deviceMeta.name.toLowerCase().startsWith(deviceMeta.brandName.toLowerCase())
                    ? deviceMeta.name
                    : `${deviceMeta.brandName} ${deviceMeta.name}`
                  : codename}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--accent-text)] font-mono text-xs">
                {deviceMeta?.codename ?? codename}
              </span>
              {deviceMeta?.aliases?.map((al) => (
                <span
                  key={al}
                  className="px-2 py-0.5 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--text-muted)] font-mono text-xs"
                >
                  {al}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap gap-4 text-xs text-[var(--text-muted)] pt-1">
              {deviceMeta?.soc && (
                <span className="flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5" /> {deviceMeta.soc}
                </span>
              )}
              {deviceMeta?.displayInfo && (
                <span className="flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5" /> {deviceMeta.displayInfo}
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                {lastCheckedDays === null
                  ? "Not checked yet"
                  : lastCheckedDays === 0
                  ? "Last checked today"
                  : `Last checked ${lastCheckedDays} day${lastCheckedDays === 1 ? "" : "s"} ago`}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={`/devices/${deviceMeta?.codename ?? codename}/feed.xml`}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] text-sm font-medium text-[var(--text)] hover:border-[var(--accent)] inline-flex items-center gap-1.5 transition-colors"
            >
              <Rss className="w-4 h-4 text-[var(--accent-text)]" /> RSS Feed
            </a>
            <Link
              href="/subscribe"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold inline-flex items-center transition-colors"
            >
              Get Alerts
            </Link>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--border)]">
          <select
            value={androidFilter}
            onChange={(e) => setAndroidFilter(e.target.value)}
            aria-label="Filter by Android version"
            className="min-h-[44px] px-3.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-sm text-[var(--text)]"
          >
            <option value="">All Android Versions</option>
            <option value="16">Android 16</option>
            <option value="15">Android 15</option>
            <option value="14">Android 14</option>
            <option value="13">Android 13</option>
          </select>
          <select
            value={officialFilter}
            onChange={(e) => setOfficialFilter(e.target.value)}
            aria-label="Filter by official status"
            className="min-h-[44px] px-3.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-sm text-[var(--text)]"
          >
            <option value="">All Statuses</option>
            <option value="official">Official Only</option>
            <option value="unofficial">Unofficial Only</option>
          </select>
        </div>
      </div>

      {/* Sticky Horizontal ROM Selector Chips */}
      {groupedRoms.length > 0 && (
        <nav
          aria-label="Jump to ROM"
          className="sticky top-16 z-30 -mx-4 px-4 py-2.5 bg-[var(--bg)]/95 backdrop-blur border-b border-[var(--border)] overflow-x-auto"
        >
          <div className="flex items-center gap-2 min-w-max">
            {groupedRoms.map((g) => (
              <a
                key={g.slug}
                href={`#rom-${g.slug}`}
                className="min-h-[44px] px-3.5 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--text)] inline-flex items-center transition-colors"
              >
                {g.name}
              </a>
            ))}
          </div>
        </nav>
      )}

      {/* ROM Cards (One Card Per ROM) */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-44 rounded-xl border border-[var(--border)] bg-[var(--surface)] animate-pulse"
            />
          ))}
        </div>
      ) : groupedRoms.length === 0 ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-2">
          <AlertCircle className="w-6 h-6 text-[var(--text-muted)] mx-auto" />
          <p className="text-[var(--text)] font-medium">
            No builds found yet for {codename}.
          </p>
          <p className="text-sm text-[var(--text-muted)]">
            Try clearing filters or check{" "}
            <Link href="/custom-roms" className="text-[var(--accent-text)] hover:underline">
              the Custom ROMs directory
            </Link>
            .
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedRoms.map(({ slug, name, latest, older }) => {
            const isSaved = Boolean(savedMap[latest.releaseId]);
            return (
              <section
                key={slug}
                id={`rom-${slug}`}
                className="scroll-mt-32 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-semibold uppercase px-2.5 py-0.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]">
                        {latest.officialStatus}
                      </span>
                      {latest.androidVersion && (
                        <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--accent-text)]">
                          Android {latest.androidVersion}
                        </span>
                      )}
                      <span className="text-xs text-[var(--text-muted)]">
                        {latest.buildDate ?? "Date unknown"} • {latest.variant}
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-[var(--text)]">
                      <Link href={`/roms/${latest.releaseId}`} className="hover:text-[var(--accent-text)]">
                        {name} {latest.romVersion ?? ""}
                      </Link>
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleBookmark(latest)}
                    aria-pressed={isSaved}
                    aria-label={isSaved ? "Remove bookmark" : "Bookmark ROM"}
                    className={`min-h-[44px] min-w-[44px] px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer transition-colors self-start ${
                      isSaved
                        ? "bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]"
                        : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] hover:border-[var(--accent)]"
                    }`}
                  >
                    <Bookmark className="w-4 h-4" fill={isSaved ? "currentColor" : "none"} />
                    {isSaved ? "Saved" : "Save"}
                  </button>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap gap-2.5">
                  {latest.downloadUrl && (
                    <a
                      href={latest.downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Download className="w-4 h-4" /> Download
                    </a>
                  )}
                  {latest.recoveryUrl && (
                    <a
                      href={latest.recoveryUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] text-sm font-medium inline-flex items-center gap-1.5 hover:border-[var(--accent)] transition-colors"
                    >
                      Recovery <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {latest.changelogUrl && (
                    <a
                      href={latest.changelogUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] text-sm font-medium inline-flex items-center gap-1.5 hover:border-[var(--accent)] transition-colors"
                    >
                      Changelog <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <Link
                    href={`/roms/${latest.releaseId}`}
                    className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-[var(--accent-text)] hover:underline inline-flex items-center"
                  >
                    Full Release Details →
                  </Link>
                </div>

                {/* Collapsed Sanitized Markdown Changelog */}
                {latest.changelog && (
                  <details className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 text-sm">
                    <summary className="cursor-pointer font-semibold text-[var(--text)] select-none min-h-[28px]">
                      Changelog
                    </summary>
                    <div className="mt-3">
                      <MarkdownChangelog
                        content={latest.changelog}
                        sourceUrl={latest.downloadUrl}
                      />
                    </div>
                  </details>
                )}

                {/* Screenshots */}
                {latest.screenshots && latest.screenshots.length > 0 && (
                  <ScreenshotGallery screenshots={latest.screenshots} romName={name} />
                )}

                {/* Older Builds Expander */}
                {older.length > 0 && (
                  <details className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 text-xs">
                    <summary className="cursor-pointer font-semibold text-[var(--text)] select-none flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                      Older builds ({older.length})
                    </summary>
                    <div className="mt-3 space-y-2">
                      {older.map((b) => (
                        <div
                          key={b.releaseId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--surface)] px-3 py-2 border border-[var(--border)]"
                        >
                          <Link
                            href={`/roms/${b.releaseId}`}
                            className="font-medium text-[var(--text)] hover:text-[var(--accent-text)]"
                          >
                            {b.romVersion ?? "Build"} • Android {b.androidVersion ?? "?"} •{" "}
                            {b.buildDate ?? "Date unknown"} ({b.variant})
                          </Link>
                          {b.downloadUrl && (
                            <a
                              href={b.downloadUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[var(--accent-text)] font-semibold hover:underline"
                            >
                              Download
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Collapsed "Not found for this device yet" */}
      {notFoundRoms.length > 0 && (
        <details className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs">
          <summary className="cursor-pointer font-semibold text-[var(--text)] select-none">
            Not found for this device yet ({notFoundRoms.length})
          </summary>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {notFoundRoms.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-lg bg-[var(--surface-muted)] px-3 py-2 border border-[var(--border)]"
              >
                <span className="font-medium text-[var(--text)]">{r.name}</span>
                {r.websiteUrl && (
                  <a
                    href={r.websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[var(--accent-text)] hover:underline"
                  >
                    Official site
                  </a>
                )}
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Collapsed "Not available for this device" */}
      {unavailableRoms.length > 0 && (
        <details className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs">
          <summary className="cursor-pointer font-semibold text-[var(--text)] select-none">
            Not available for this device ({unavailableRoms.length})
          </summary>
          <div className="mt-3 space-y-2">
            {unavailableRoms.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-lg bg-[var(--surface-muted)] px-3 py-2 border border-[var(--border)]"
              >
                <span className="font-medium text-[var(--text)]">{r.name}</span>
                <span className="text-[var(--text-muted)]">{r.reason}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
