"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Search, Smartphone, ShieldCheck, Zap, ArrowRight } from "lucide-react";
import { RomCard, RomCardItem } from "@/components/RomCard";
import { PhoneFinder } from "@/components/PhoneFinder";

export default function HomePage() {
  const [latestRoms, setLatestRoms] = useState<RomCardItem[]>([]);

  useEffect(() => {
    fetch("/api/roms")
      .then((r) => r.json())
      .then((d) => setLatestRoms((d.releases ?? []).slice(0, 6)))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-16">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-[#121821] via-[#0f1620] to-[#0b1318] p-8 sm:p-12">
        <div className="max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-medium">
            <Zap className="w-3.5 h-3.5" />
            AI-Verified Android ROM Discovery
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
            Every Custom ROM for Your Device,{" "}
            <span className="text-emerald-400">Verified &amp; Organized.</span>
          </h1>
          <p className="text-slate-300 text-base sm:text-lg leading-relaxed">
            ROMRadar automatically monitors official OTA JSONs, GitHub releases, SourceForge, and Telegram channels—extracting build dates, compatibility codenames, and verified original download links.
          </p>

          <form action="/roms" method="GET" className="flex flex-col sm:flex-row gap-3 pt-2">
            <div className="relative flex-1">
              <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                name="q"
                placeholder="Search by device, codename (e.g. veux, peux), or ROM name..."
                className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-[#0b0f14] border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <button
              type="submit"
              className="px-6 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold transition cursor-pointer"
            >
              Search ROMs
            </button>
          </form>

          <PhoneFinder />

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 pt-1">
            <span>Popular Devices:</span>
            <Link
              href="/devices/veux"
              className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-emerald-500/20 hover:text-emerald-300 text-slate-200 border border-slate-700 transition"
            >
              POCO X4 Pro 5G (veux)
            </Link>
            <Link
              href="/devices/marble"
              className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-emerald-500/20 hover:text-emerald-300 text-slate-200 border border-slate-700 transition"
            >
              POCO F5 (marble)
            </Link>
            <Link
              href="/devices/shiba"
              className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-emerald-500/20 hover:text-emerald-300 text-slate-200 border border-slate-700 transition"
            >
              Pixel 8 (shiba)
            </Link>
            <Link
              href="/devices/salami"
              className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-emerald-500/20 hover:text-emerald-300 text-slate-200 border border-slate-700 transition"
            >
              OnePlus 11 (salami)
            </Link>
            <Link
              href="/devices"
              className="px-2.5 py-1 rounded-lg bg-slate-800/60 hover:bg-slate-700 text-emerald-300 transition"
            >
              All 15 Devices →
            </Link>
          </div>
        </div>
      </section>

      {/* Latest Verified ROMs */}
      {latestRoms.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-white">Latest Verified Builds</h2>
              <p className="text-sm text-slate-400">Recently collected &amp; link-checked releases</p>
            </div>
            <Link
              href="/roms"
              className="text-sm font-medium text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
            >
              View all <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {latestRoms.map((item) => (
              <RomCard key={item.releaseId} item={item} />
            ))}
          </div>
        </section>
      )}

      {/* Value Pillars */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="rounded-2xl border border-slate-800 bg-[#121821] p-6 space-y-3">
          <Smartphone className="w-7 h-7 text-emerald-400" />
          <h2 className="text-lg font-bold text-white">Exact Codename Compatibility</h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            Strict codename tracking (like <code className="text-emerald-300">veux</code> and{" "}
            <code className="text-emerald-300">peux</code>) prevents flashing incompatible builds.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#121821] p-6 space-y-3">
          <ShieldCheck className="w-7 h-7 text-emerald-400" />
          <h2 className="text-lg font-bold text-white">Original Links Only</h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            We never mirror or modify ROM ZIPs. Every release links to the original maintainer source with verification timestamps and broken-link reporting.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#121821] p-6 space-y-3">
          <Zap className="w-7 h-7 text-emerald-400" />
          <h2 className="text-lg font-bold text-white">Compare &amp; Track History</h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            Compare Android versions, GApps variants, known bugs, and firmware requirements side-by-side, and keep historical &amp; discontinued builds accessible.
          </p>
        </div>
      </section>
    </div>
  );
}
