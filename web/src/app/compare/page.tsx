"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { GitCompare } from "lucide-react";

interface CompareItem {
  release: {
    id: number;
    androidVersion: string | null;
    romVersion: string | null;
    buildDate: string | null;
    variant: string;
    downloadUrl: string | null;
    knownBugs: string | null;
    gappsReq: string | null;
    kernelInfo: string | null;
    selinuxStatus: string | null;
  };
  deviceRom: {
    officialStatus: string;
    lifecycleStatus: string;
  };
  device: {
    name: string;
    codename: string;
  };
  romProject: {
    name: string;
  };
  categories: string[];
}

interface AvailableRom {
  releaseId: number;
  romName: string;
  romVersion: string | null;
  androidVersion: string | null;
  deviceCodename: string;
}

function CompareInner() {
  const searchParams = useSearchParams();
  const [selectedIds, setSelectedIds] = useState<number[]>(() =>
    (searchParams.get("ids") ?? "")
      .split(",")
      .map((x) => Number(x.trim()))
      .filter((n) => Number.isInteger(n) && n > 0)
      .slice(0, 4)
  );
  const [available, setAvailable] = useState<AvailableRom[]>([]);
  const [items, setItems] = useState<CompareItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/roms")
      .then((r) => {
        if (!r.ok) throw new Error("Failed to load available ROMs.");
        return r.json();
      })
      .then((d) => setAvailable(d.releases ?? []))
      .catch(() => setError("Could not load ROM list."));
  }, []);

  useEffect(() => {
    if (selectedIds.length === 0) {
      setItems([]);
      return;
    }
    setLoading(true);
    setError("");
    fetch(`/api/compare?ids=${selectedIds.join(",")}`)
      .then((r) => {
        if (!r.ok) throw new Error("Failed to load comparison.");
        return r.json();
      })
      .then((data) => setItems(data.items ?? []))
      .catch(() => setError("Could not load comparison data."))
      .finally(() => setLoading(false));
  }, [selectedIds]);

  const toggleId = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length < 4
        ? [...prev, id]
        : prev
    );
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-white flex items-center gap-2.5">
          <GitCompare className="w-7 h-7 text-emerald-400" />
          Compare Custom ROMs
        </h1>
        <p className="text-slate-400 mt-1">
          Select up to 4 ROMs below to compare them side-by-side.
        </p>
      </div>

      {available.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {available.map((r) => {
            const active = selectedIds.includes(r.releaseId);
            return (
              <button
                key={r.releaseId}
                onClick={() => toggleId(r.releaseId)}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
                  active
                    ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300"
                    : "bg-[#121821] border-slate-800 text-slate-300 hover:border-slate-700"
                }`}
              >
                {r.romName} {r.romVersion ?? ""} (A{r.androidVersion ?? "?"} • {r.deviceCodename})
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-slate-400 text-sm">Loading comparison...</div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#121821] p-8 text-slate-400 text-sm">
          Select 1 to 4 ROMs above to compare their specs side-by-side.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-[#121821]">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-800 bg-[#0f141c] text-slate-300">
              <tr>
                <th className="p-4 font-semibold">Attribute</th>
                {items.map((it) => (
                  <th key={it.release.id} className="p-4 font-bold text-white">
                    <Link href={`/roms/${it.release.id}`} className="hover:text-emerald-400">
                      {it.romProject.name} {it.release.romVersion ?? ""}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-slate-300">
              <tr>
                <td className="p-4 font-medium text-slate-400">Device</td>
                {items.map((it) => (
                  <td key={it.release.id} className="p-4">
                    {it.device.name} ({it.device.codename})
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-400">Android Version</td>
                {items.map((it) => (
                  <td key={it.release.id} className="p-4">
                    {it.release.androidVersion ?? "Unknown"}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-400">Official Status</td>
                {items.map((it) => (
                  <td key={it.release.id} className="p-4 uppercase text-xs font-semibold">
                    {it.deviceRom.officialStatus}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-400">Latest Build Date</td>
                {items.map((it) => (
                  <td key={it.release.id} className="p-4">
                    {it.release.buildDate ?? "Unknown"}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-400">Variant / GApps</td>
                {items.map((it) => (
                  <td key={it.release.id} className="p-4">
                    {it.release.variant} — {it.release.gappsReq ?? "See ROM page"}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-400">Categories</td>
                {items.map((it) => (
                  <td key={it.release.id} className="p-4">
                    {it.categories.join(", ") || "—"}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-400">Kernel / SELinux</td>
                {items.map((it) => (
                  <td key={it.release.id} className="p-4">
                    {it.release.kernelInfo ?? "Unknown"} ({it.release.selinuxStatus ?? "Unknown"})
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-400">Known Bugs</td>
                {items.map((it) => (
                  <td key={it.release.id} className="p-4 text-xs">
                    {it.release.knownBugs ?? "None reported / Unknown"}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-slate-400">Download Availability</td>
                {items.map((it) => (
                  <td key={it.release.id} className="p-4">
                    {it.release.downloadUrl ? (
                      <a
                        href={it.release.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-400 underline"
                      >
                        Original Link
                      </a>
                    ) : (
                      "Unavailable"
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function ComparePage() {
  return (
    <Suspense fallback={<div className="text-slate-400 text-sm">Loading...</div>}>
      <CompareInner />
    </Suspense>
  );
}
