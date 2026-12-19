"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Bookmark,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  GitCompare,
  Cpu,
  Image as ImageIcon,
} from "lucide-react";
import { isBookmarked, toggleBookmark } from "@/lib/bookmarks";
import { getCompareIds, toggleCompareId } from "@/components/CompareFloatingBar";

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
  const [inCompare, setInCompare] = useState(false);

  useEffect(() => {
    setSaved(isBookmarked(item.releaseId));
    setInCompare(getCompareIds().includes(item.releaseId));
    const sync = () => setInCompare(getCompareIds().includes(item.releaseId));
    window.addEventListener("romradar_compare_change", sync);
    return () => window.removeEventListener("romradar_compare_change", sync);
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
      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
      : item.officialStatus === "unofficial"
      ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
      : "bg-slate-700/40 text-slate-300 border-slate-600/40";

  return (
    <div className="group rounded-2xl border border-slate-800 bg-[#121821] hover:border-emerald-500/40 transition-all p-5 flex flex-col justify-between gap-4">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-[11px] font-semibold uppercase px-2 py-0.5 rounded-full border ${officialBadge}`}>
                {item.officialStatus}
              </span>
              {item.androidVersion && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
                  Android {item.androidVersion}
                </span>
              )}
              {item.lifecycleStatus === "discontinued" && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
                  Discontinued
                </span>
              )}
              {(item.screenshotCount ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                  <ImageIcon className="w-3 h-3" />
                  {item.screenshotCount}
                </span>
              )}
            </div>
            <Link
              href={`/roms/${item.releaseId}`}
              className="mt-2.5 block text-lg font-bold text-white group-hover:text-emerald-400 transition"
            >
              {item.romName} {item.romVersion ?? ""}
            </Link>
            <p className="text-sm text-slate-400 flex items-center gap-1.5 mt-0.5">
              <Cpu className="w-3.5 h-3.5 text-slate-500" />
              {item.deviceName.toLowerCase().startsWith(item.brandName.toLowerCase())
                ? item.deviceName
                : `${item.brandName} ${item.deviceName}`}{" "}
              ({item.deviceCodename})
            </p>
          </div>

          <button
            onClick={handleBookmark}
            aria-pressed={saved}
            title={saved ? "Remove bookmark" : "Bookmark ROM"}
            className={`p-2 rounded-xl border transition ${
              saved
                ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                : "border-slate-700/80 text-slate-400 hover:text-white hover:border-slate-600"
            }`}
          >
            <Bookmark className="w-4 h-4" fill={saved ? "currentColor" : "none"} />
          </button>
        </div>

        {item.categories && item.categories.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {item.categories.slice(0, 3).map((cat) => (
              <span
                key={cat.slug}
                className="text-[11px] px-2 py-0.5 rounded-md bg-slate-800/80 text-slate-300"
              >
                {cat.name}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-1.5">
          {item.verificationStatus === "verified" ||
          item.verificationStatus === "auto_published" ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
          )}
          <span>{item.buildDate ?? "Date unknown"}</span>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => toggleCompareId(item.releaseId)}
            aria-pressed={inCompare}
            className={`flex items-center gap-1 transition cursor-pointer ${
              inCompare ? "text-emerald-400 font-semibold" : "hover:text-emerald-300"
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" />
            {inCompare ? "Added" : "Compare"}
          </button>
          <Link
            href={`/roms/${item.releaseId}`}
            className="text-emerald-400 hover:text-emerald-300 font-medium flex items-center gap-1 transition"
          >
            Details
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
