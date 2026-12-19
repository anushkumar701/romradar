"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Fuse from "fuse.js";
import { Smartphone } from "lucide-react";

interface DeviceItem {
  id: number;
  name: string;
  codename: string;
  brandName: string;
  aliases: string[];
  marketingNames?: string[];
  romCount: number;
}

export function PhoneFinder() {
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    fetch("/api/devices")
      .then((r) => r.json())
      .then((d) => setDevices(d.devices ?? []))
      .catch(() => {});
  }, []);

  const fuse = useMemo(
    () =>
      new Fuse(devices, {
        keys: ["name", "codename", "brandName", "aliases", "marketingNames"],
        threshold: 0.35,
      }),
    [devices]
  );

  const matches = useMemo(() => {
    const q = query.trim();
    if (!q) return [];
    return fuse.search(q).slice(0, 5).map((r) => r.item);
  }, [fuse, query]);

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#0d131b] p-4 space-y-3">
      <label className="block text-xs font-semibold uppercase tracking-wide text-emerald-300">
        What&apos;s your phone?
      </label>
      <div className="relative">
        <Smartphone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type your phone model (e.g. Redmi Note 11 Pro+ 5G, POCO F5, Pixel 8, veux)..."
          className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#0b0f14] border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
        />
      </div>
      {matches.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          {matches.map((d) => (
            <Link
              key={d.id}
              href={`/devices/${d.codename}`}
              className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#121821] px-3 py-2 text-xs hover:border-emerald-500/40 transition"
            >
              <div>
                <div className="font-semibold text-white">
                  {d.name.toLowerCase().startsWith(d.brandName.toLowerCase())
                    ? d.name
                    : `${d.brandName} ${d.name}`}
                </div>
                <div className="text-slate-400">Codename: {d.codename}</div>
              </div>
              <span className="text-emerald-400 font-semibold">{d.romCount} ROMs →</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
