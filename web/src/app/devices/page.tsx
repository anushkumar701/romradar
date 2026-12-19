"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Search, Smartphone, Cpu } from "lucide-react";

interface DeviceItem {
  id: number;
  name: string;
  codename: string;
  aliases: string[];
  soc: string | null;
  displayInfo: string | null;
  brandName: string;
  brandSlug: string;
  romCount: number;
}

interface BrandItem {
  id: number;
  name: string;
  slug: string;
}

export default function DevicesPage() {
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [brands, setBrands] = useState<BrandItem[]>([]);
  const [query, setQuery] = useState("");
  const [selectedBrand, setSelectedBrand] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (selectedBrand) params.set("brand", selectedBrand);

    setLoading(true);
    fetch(`/api/devices?${params.toString()}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((data) => {
        setDevices(data.devices ?? []);
        setBrands(data.brands ?? []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [query, selectedBrand]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-white">Supported Devices</h1>
        <p className="text-slate-400 mt-1">
          Browse by brand or search by device name and codename.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search device name or codename (e.g. veux, peux)..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#121821] border border-slate-800 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
        <select
          value={selectedBrand}
          onChange={(e) => setSelectedBrand(e.target.value)}
          className="px-4 py-2.5 rounded-xl bg-[#121821] border border-slate-800 text-slate-200 focus:outline-none focus:border-emerald-500"
        >
          <option value="">All Brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.slug}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="text-slate-400 text-sm">Loading devices...</div>
      ) : devices.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#121821] p-8 text-center text-slate-400">
          No devices found matching your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {devices.map((d) => (
            <Link
              key={d.id}
              href={`/devices/${d.codename}`}
              className="rounded-2xl border border-slate-800 bg-[#121821] hover:border-emerald-500/40 p-5 transition flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase text-emerald-400">
                    {d.brandName}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 font-mono">
                    {d.codename}
                    {d.aliases?.length ? ` / ${d.aliases.join(", ")}` : ""}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-slate-400" />
                  {d.name}
                </h2>
                {d.soc && (
                  <p className="text-xs text-slate-400 flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-slate-500" />
                    {d.soc}
                  </p>
                )}
              </div>
              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                <span>{d.romCount} tracked ROMs</span>
                <span className="text-emerald-400 font-medium">View ROMs →</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
