"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookmarkedRom, getBookmarks, toggleBookmark } from "@/lib/bookmarks";
import { Bookmark, Trash2, ExternalLink } from "lucide-react";

export default function BookmarksPage() {
  const [items, setItems] = useState<BookmarkedRom[]>([]);

  useEffect(() => {
    setItems(getBookmarks());
  }, []);

  const remove = (item: BookmarkedRom) => {
    toggleBookmark(item);
    setItems(getBookmarks());
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-[var(--text)] flex items-center gap-2.5">
          <Bookmark className="w-7 h-7 text-[var(--accent)]" />
          Your Bookmarks
        </h1>
        <p className="text-[var(--text-muted)] text-sm mt-1">
          Saved locally in your browser—no account required.
        </p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-10 text-center text-[var(--text-muted)] text-sm">
          You haven&apos;t bookmarked any ROMs yet.{" "}
          <Link href="/roms" className="text-[var(--accent-text)] underline">
            Explore ROMs
          </Link>
          .
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((item) => (
            <div
              key={item.releaseId}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <span className="text-xs uppercase font-semibold text-[var(--accent-text)]">
                  {item.officialStatus}
                </span>
                <h2 className="text-lg font-bold text-[var(--text)] mt-1">
                  {item.romName} {item.romVersion ?? ""}
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  {item.deviceName} ({item.deviceCodename}) • Android{" "}
                  {item.androidVersion ?? "?"}
                </p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-[var(--border)] text-xs">
                <button
                  onClick={() => remove(item)}
                  className="text-rose-500 hover:text-rose-400 flex items-center gap-1 cursor-pointer min-h-[36px]"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
                <Link
                  href={`/roms/${item.releaseId}`}
                  className="text-[var(--accent-text)] font-medium flex items-center gap-1 min-h-[36px]"
                >
                  View Details <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
