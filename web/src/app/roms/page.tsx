"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RomCard, RomCardItem } from "@/components/RomCard";
import { Search } from "lucide-react";

const CATEGORIES = [
  { slug: "", label: "All Categories" },
  { slug: "aosp-based", label: "AOSP-based" },
  { slug: "lineageos-based", label: "LineageOS-based" },
  { slug: "pixel-based", label: "Pixel-based" },
  { slug: "hyperos-based", label: "MIUI/HyperOS-based" },
  { slug: "gaming-focused", label: "Gaming-focused" },
  { slug: "privacy-focused", label: "Privacy-focused" },
  { slug: "lightweight", label: "Lightweight" },
  { slug: "performance-focused", label: "Performance-focused" },
];

function RomsExplorerInner() {
  const searchParams = useSearchParams();
  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const [android, setAndroid] = useState(searchParams.get("android") ?? "");
  const [official, setOfficial] = useState(searchParams.get("official") ?? "");
  const [category, setCategory] = useState(searchParams.get("category") ?? "");
  const [variantFilter, setVariantFilter] = useState("");
  const [sortBy, setSortBy] = useState<"latest" | "name">("latest");
  const [releases, setReleases] = useState<RomCardItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (android) p.set("android", android);
    if (official) p.set("official", official);
    if (category) p.set("category", category);

    setLoading(true);
    fetch(`/api/roms?${p.toString()}`)
      .then((r) => r.json())
      .then((data) => setReleases(data.releases ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [q, android, official, category]);

  const displayed = [...releases]
    .filter((r) => !variantFilter || r.variant === variantFilter)
    .sort((a, b) => {
      if (sortBy === "name") return a.romName.localeCompare(b.romName);
      return (b.buildDate ?? "").localeCompare(a.buildDate ?? "");
    });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-white">Explore Custom ROMs</h1>
        <p className="text-slate-400 mt-1">
          Filter by device, codename, Android version, variant, or category.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ROM, device, or codename..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#121821] border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
        <select
          value={android}
          onChange={(e) => setAndroid(e.target.value)}
          className="px-3 py-2.5 rounded-xl bg-[#121821] border border-slate-800 text-sm text-slate-200"
        >
          <option value="">All Android</option>
          <option value="17">Android 17</option>
          <option value="16">Android 16</option>
          <option value="15">Android 15</option>
          <option value="14">Android 14</option>
          <option value="13">Android 13</option>
        </select>
        <select
          value={official}
          onChange={(e) => setOfficial(e.target.value)}
          className="px-3 py-2.5 rounded-xl bg-[#121821] border border-slate-800 text-sm text-slate-200"
        >
          <option value="">Official &amp; Unofficial</option>
          <option value="official">Official Only</option>
          <option value="unofficial">Unofficial Only</option>
        </select>
        <select
          value={variantFilter}
          onChange={(e) => setVariantFilter(e.target.value)}
          className="px-3 py-2.5 rounded-xl bg-[#121821] border border-slate-800 text-sm text-slate-200"
        >
          <option value="">All Variants</option>
          <option value="gapps">GApps</option>
          <option value="vanilla">Vanilla</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "latest" | "name")}
          className="px-3 py-2.5 rounded-xl bg-[#121821] border border-slate-800 text-sm text-slate-200"
        >
          <option value="latest">Sort: Latest Build</option>
          <option value="name">Sort: ROM Name</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c.slug}
              onClick={() => setCategory(c.slug)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                category === c.slug
                  ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                  : "bg-[#121821] border-slate-800 text-slate-400 hover:text-white"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        {!loading && (
          <span className="text-xs text-slate-400">
            Showing <strong className="text-white">{displayed.length}</strong>{" "}
            {displayed.length === 1 ? "ROM" : "ROMs"}
          </span>
        )}
      </div>

      {loading ? (
        <div className="text-slate-400 text-sm">Loading releases...</div>
      ) : displayed.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#121821] p-10 text-center text-slate-400">
          No matching ROM releases found.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {displayed.map((item) => (
            <RomCard key={item.releaseId} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function RomsPage() {
  return (
    <Suspense fallback={<div className="text-slate-400 text-sm">Loading...</div>}>
      <RomsExplorerInner />
    </Suspense>
  );
}
