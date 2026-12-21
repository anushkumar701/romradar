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
  const [sortBy, setSortBy] = useState<"most_roms" | "name">("most_roms");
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

  const sortedDevices = [...devices].sort((a, b) =>
    sortBy === "name"
      ? a.name.localeCompare(b.name)
      : b.romCount - a.romCount || a.name.localeCompare(b.name)
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold text-[var(--text)]">Supported Devices</h1>
            {!loading && (
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--accent-text)]">
                {devices.length} {devices.length === 1 ? "device" : "devices"}
              </span>
            )}
          </div>
          <p className="text-[var(--text-muted)] mt-1">
            Browse by brand, sorted by most available custom ROMs.
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search device name or codename (e.g. veux, peux)..."
            className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] placeholder-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
        </div>
        <select
          value={selectedBrand}
          onChange={(e) => setSelectedBrand(e.target.value)}
          aria-label="Filter by brand"
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
        >
          <option value="">All Brands ({brands.length})</option>
          {brands.map((b) => (
            <option key={b.id} value={b.slug}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "most_roms" | "name")}
          aria-label="Sort devices"
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
        >
          <option value="most_roms">Sort: Most ROMs</option>
          <option value="name">Sort: Name (A–Z)</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-40 rounded-xl border border-[var(--border)] bg-[var(--surface)] animate-pulse"
            />
          ))}
        </div>
      ) : sortedDevices.length === 0 ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-[var(--text-muted)]">
          No devices found matching your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {sortedDevices.map((d) => (
            <Link
              key={d.id}
              href={`/devices/${d.codename}`}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] p-5 transition flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase text-[var(--accent-text)]">
                    {d.brandName}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--text-muted)] font-mono">
                    {d.codename}
                    {d.aliases?.length ? ` / ${d.aliases.join(", ")}` : ""}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-[var(--text)] flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  {d.name}
                </h2>
                {d.soc && (
                  <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    {d.soc}
                  </p>
                )}
              </div>
              <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span className="font-semibold text-[var(--text)]">
                  {d.romCount} published {d.romCount === 1 ? "ROM" : "ROMs"}
                </span>
                <span className="text-[var(--accent-text)] font-medium">View ROMs →</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
