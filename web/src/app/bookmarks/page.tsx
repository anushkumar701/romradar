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
        <h1 className="text-3xl font-bold text-white flex items-center gap-2.5">
          <Bookmark className="w-7 h-7 text-emerald-400" />
          Your Bookmarks
        </h1>
        <p className="text-slate-400 text-sm mt-1">
          Saved locally in your browser—no account required.
        </p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#121821] p-10 text-center text-slate-400 text-sm">
          You haven&apos;t bookmarked any ROMs yet.{" "}
          <Link href="/roms" className="text-emerald-400 underline">
            Explore ROMs
          </Link>
          .
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((item) => (
            <div
              key={item.releaseId}
              className="rounded-2xl border border-slate-800 bg-[#121821] p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <span className="text-xs uppercase font-semibold text-emerald-400">
                  {item.officialStatus}
                </span>
                <h2 className="text-lg font-bold text-white mt-1">
                  {item.romName} {item.romVersion ?? ""}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  {item.deviceName} ({item.deviceCodename}) • Android{" "}
                  {item.androidVersion ?? "?"}
                </p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-slate-800 text-xs">
                <button
                  onClick={() => remove(item)}
                  className="text-rose-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
                <Link
                  href={`/roms/${item.releaseId}`}
                  className="text-emerald-400 font-medium flex items-center gap-1"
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
