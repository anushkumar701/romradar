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

export function PhoneFinder({ initialDevices }: { initialDevices?: DeviceItem[] }) {
  const [devices, setDevices] = useState<DeviceItem[]>(initialDevices ?? []);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (initialDevices && initialDevices.length > 0) return;
    fetch("/api/devices")
      .then((r) => r.json())
      .then((d) => setDevices(d.devices ?? []))
      .catch(() => {});
  }, [initialDevices]);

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
    return fuse.search(q).slice(0, 6).map((r) => r.item);
  }, [fuse, query]);

  return (
    <div className="space-y-3">
      <label
        htmlFor="phone-finder-input"
        className="block text-sm font-semibold text-[var(--text)]"
      >
        What&apos;s your phone?
      </label>
      <div className="relative">
        <Smartphone className="w-5 h-5 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          id="phone-finder-input"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search model, codename, or regional name (e.g. POCO X4 Pro 5G, Redmi Note 11 Pro+ 5G, veux)..."
          className="w-full min-h-[48px] pl-11 pr-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-base text-[var(--text)] placeholder:text-[var(--text-muted)]"
        />
      </div>
      {query.trim() && matches.length === 0 && (
        <p className="text-sm text-[var(--text-muted)]">
          No matching device found yet.{" "}
          <Link href="/submit" className="text-[var(--accent-text)] font-medium hover:underline">
            Submit a device or source →
          </Link>
        </p>
      )}
      {matches.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          {matches.map((d) => (
            <Link
              key={d.id}
              href={`/devices/${d.codename}`}
              className="min-h-[44px] flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm hover:border-[var(--accent)] transition-colors"
            >
              <div>
                <div className="font-semibold text-[var(--text)]">
                  {d.name.toLowerCase().startsWith(d.brandName.toLowerCase())
                    ? d.name
                    : `${d.brandName} ${d.name}`}
                </div>
                <div className="text-xs text-[var(--text-muted)]">Codename: {d.codename}</div>
              </div>
              <span className="text-xs font-semibold text-[var(--accent-text)] shrink-0">
                {d.romCount} ROMs →
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
