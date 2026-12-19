"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Bookmark,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Cpu,
  Image as ImageIcon,
} from "lucide-react";
import { isBookmarked, toggleBookmark } from "@/lib/bookmarks";

export interface RomCardItem {
  releaseId: number;
  romName: string;
  romSlug: string;
  deviceName: string;
  deviceCodename: string;
  brandName: string;
  androidVersion: string | null;
  romVersion: string | null;
  buildDate: string | null;
  variant: string;
  officialStatus: string;
  lifecycleStatus: string;
  verificationStatus: string;
  maintainerName: string | null;
  screenshotCount?: number;
  categories?: { name: string; slug: string }[];
}

export function RomCard({ item }: { item: RomCardItem }) {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSaved(isBookmarked(item.releaseId));
  }, [item.releaseId]);

  const handleBookmark = (e: React.MouseEvent) => {
    e.preventDefault();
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
    setSaved(next);
  };

  const officialBadge =
    item.officialStatus === "official"
      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
      : item.officialStatus === "unofficial"
      ? "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30"
      : "bg-[var(--surface-muted)] text-[var(--text-muted)] border-[var(--border)]";

  const displayDevice = item.deviceName
    .toLowerCase()
    .startsWith(item.brandName.toLowerCase())
    ? item.deviceName
    : `${item.brandName} ${item.deviceName}`;

  return (
    <article className="rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] transition-colors p-5 flex flex-col justify-between gap-4">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`text-[11px] font-semibold uppercase px-2.5 py-0.5 rounded-full border ${officialBadge}`}
            >
              {item.officialStatus}
            </span>
            {item.androidVersion && (
              <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[var(--surface-muted)] text-[var(--text)] border border-[var(--border)]">
                Android {item.androidVersion}
              </span>
            )}
            {(item.screenshotCount ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--surface-muted)] text-[var(--accent-text)] border border-[var(--border)]">
                <ImageIcon className="w-3 h-3" />
                {item.screenshotCount}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleBookmark}
            aria-pressed={saved}
            aria-label={saved ? "Remove bookmark" : "Bookmark ROM"}
            className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border transition-colors cursor-pointer shrink-0 ${
              saved
                ? "bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]"
                : "border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--accent)]"
            }`}
          >
            <Bookmark className="w-4 h-4" fill={saved ? "currentColor" : "none"} />
          </button>
        </div>

        <Link
          href={`/roms/${item.releaseId}`}
          className="mt-2 block text-lg font-bold text-[var(--text)] hover:text-[var(--accent-text)] transition-colors"
        >
          {item.romName} {item.romVersion ?? ""}
        </Link>
        <p className="text-sm text-[var(--text-muted)] flex items-center gap-1.5 mt-0.5">
          <Cpu className="w-3.5 h-3.5 shrink-0" />
          {displayDevice} ({item.deviceCodename})
        </p>

        {item.categories && item.categories.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {item.categories.slice(0, 3).map((cat) => (
              <span
                key={cat.slug}
                className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--surface-muted)] text-[var(--text-muted)] border border-[var(--border)]"
              >
                {cat.name}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--text-muted)]">
        <div className="flex items-center gap-1.5">
          {item.verificationStatus === "verified" ||
          item.verificationStatus === "auto_published" ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-text)]" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
          )}
          <span>{item.buildDate ?? "Date unknown"}</span>
        </div>

        <Link
          href={`/roms/${item.releaseId}`}
          className="min-h-[44px] inline-flex items-center gap-1 font-semibold text-[var(--accent-text)] hover:underline"
        >
          View Details <ExternalLink className="w-3.5 h-3.5" />
        </Link>
      </div>
    </article>
  );
}
