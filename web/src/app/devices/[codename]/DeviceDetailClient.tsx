"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { RomCard, RomCardItem } from "@/components/RomCard";
import { Smartphone, Bell, AlertCircle, History, Cpu, Monitor, ExternalLink, ShieldCheck } from "lucide-react";

interface DeviceMeta {
  name: string;
  codename: string;
  aliases: string[];
  unifiedGroupId: string | null;
  soc: string | null;
  displayInfo: string | null;
  brandName: string;
}

export default function DeviceDetailPage({
  params,
}: {
  params: Promise<{ codename: string }>;
}) {
  const { codename } = use(params);
  const [deviceMeta, setDeviceMeta] = useState<DeviceMeta | null>(null);
  const [releases, setReleases] = useState<RomCardItem[]>([]);
  const [unavailableRoms, setUnavailableRoms] = useState<
    { id: number; name: string; slug: string; reason: string }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [androidFilter, setAndroidFilter] = useState("");
  const [officialFilter, setOfficialFilter] = useState("");
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    fetch(`/api/devices?q=${encodeURIComponent(codename)}&includeUnavailable=true`)
      .then((r) => r.json())
      .then((d) => {
        const match = (d.devices ?? []).find(
          (x: DeviceMeta) =>
            x.codename.toLowerCase() === codename.toLowerCase() ||
            (x.aliases ?? []).some((a) => a.toLowerCase() === codename.toLowerCase())
        );
        if (match) setDeviceMeta(match);
        setUnavailableRoms(d.unavailableRoms ?? []);
      })
      .catch(() => {});
  }, [codename]);

  useEffect(() => {
    const p = new URLSearchParams({ codename });
    if (androidFilter) p.set("android", androidFilter);
    if (officialFilter) p.set("official", officialFilter);
    if (showHistory) p.set("includeOld", "true");

    setLoading(true);
    fetch(`/api/roms?${p.toString()}`)
      .then((r) => r.json())
      .then((data) => setReleases(data.releases ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [codename, androidFilter, officialFilter, showHistory]);

  const deviceTitle = deviceMeta?.name || releases[0]?.deviceName || codename.toUpperCase();

  return (
    <div className="space-y-8">
      <div className="rounded-2xl border border-slate-800 bg-[#121821] p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-emerald-400 font-mono uppercase">
              <Smartphone className="w-4 h-4" />
              {deviceMeta?.brandName ? `${deviceMeta.brandName} • ` : ""}
              Codename: {deviceMeta?.codename ?? codename}
              {deviceMeta?.aliases?.length ? ` / ${deviceMeta.aliases.join(", ")}` : ""}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">{deviceTitle}</h1>
            <p className="text-sm text-slate-400">
              Showing verified &amp; auto-published custom ROM builds compatible with{" "}
              <code className="text-emerald-300">{codename}</code>.
            </p>
          </div>
          <Link
            href="/subscribe"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25 text-sm font-medium transition shrink-0"
          >
            <Bell className="w-4 h-4" />
            Get Release Alerts
          </Link>
        </div>

        {/* Hardware & Unified Compatibility Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-800/80 text-xs">
          <div className="flex items-center gap-2.5 text-slate-300">
            <Cpu className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <div className="text-slate-500">Processor (SoC)</div>
              <div className="font-medium">{deviceMeta?.soc ?? "Qualcomm Snapdragon 695 5G"}</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5 text-slate-300">
            <Monitor className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <div className="text-slate-500">Display</div>
              <div className="font-medium">{deviceMeta?.displayInfo ?? '6.67" FHD+ 120Hz AMOLED'}</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5 text-slate-300">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <div className="text-slate-500">Unified Compatibility</div>
              <div className="font-medium">
                {deviceMeta?.aliases?.length
                  ? `${deviceMeta.codename} & ${deviceMeta.aliases.join(", ")} unified builds`
                  : "Verify exact codename"}
              </div>
            </div>
          </div>
        </div>

        {codename.toLowerCase() === "veux" && (
          <div className="flex flex-wrap gap-2 pt-1 text-xs">
            <a
              href="https://xdaforums.com/f/redmi-note-11-pro-5g-peux-poco-x4-pro-5g-veux.1857/"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center gap-1.5 transition"
            >
              XDA Forum (veux/peux) <ExternalLink className="w-3 h-3 text-emerald-400" />
            </a>
            <a
              href="https://sourceforge.net/projects/recovery-for-veux/"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center gap-1.5 transition"
            >
              TWRP / OrangeFox Recovery <ExternalLink className="w-3 h-3 text-emerald-400" />
            </a>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={androidFilter}
            onChange={(e) => setAndroidFilter(e.target.value)}
            className="px-4 py-2 rounded-xl bg-[#121821] border border-slate-800 text-sm text-slate-200"
          >
            <option value="">All Android Versions</option>
            <option value="17">Android 17</option>
            <option value="16">Android 16</option>
            <option value="15">Android 15</option>
            <option value="14">Android 14</option>
            <option value="13">Android 13</option>
          </select>
          <select
            value={officialFilter}
            onChange={(e) => setOfficialFilter(e.target.value)}
            className="px-4 py-2 rounded-xl bg-[#121821] border border-slate-800 text-sm text-slate-200"
          >
            <option value="">All Statuses</option>
            <option value="official">Official Only</option>
            <option value="unofficial">Unofficial Only</option>
          </select>
          <button
            onClick={() => setShowHistory(!showHistory)}
            className={`px-4 py-2 rounded-xl border text-sm flex items-center gap-2 transition cursor-pointer ${
              showHistory
                ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                : "bg-[#121821] border-slate-800 text-slate-300 hover:border-slate-700"
            }`}
          >
            <History className="w-4 h-4" />
            {showHistory ? "Showing Full Update History" : "Include Older Builds"}
          </button>
        </div>
        {!loading && (
          <span className="text-xs text-slate-400">
            Showing <strong className="text-white">{releases.length}</strong>{" "}
            {releases.length === 1 ? "release" : "releases"}
          </span>
        )}
      </div>

      {loading ? (
        <div className="text-slate-400 text-sm">Loading ROMs for {codename}...</div>
      ) : releases.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#121821] p-8 text-center space-y-2">
          <AlertCircle className="w-6 h-6 text-slate-500 mx-auto" />
          <p className="text-slate-300 font-medium">No ROM releases found yet for {codename}.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {releases.map((item) => (
            <RomCard key={item.releaseId} item={item} />
          ))}
        </div>
      )}

      {unavailableRoms.length > 0 && (
        <details className="rounded-2xl border border-slate-800 bg-[#121821] p-4 text-xs text-slate-300">
          <summary className="cursor-pointer font-semibold text-slate-200 select-none">
            Not available for this device ({unavailableRoms.length})
          </summary>
          <div className="mt-3 space-y-2">
            {unavailableRoms.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-lg bg-[#0b0f14] px-3 py-2 border border-slate-800/80"
              >
                <span className="font-medium text-white">{r.name}</span>
                <span className="text-slate-400">{r.reason}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
