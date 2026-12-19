"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GitCompare, X } from "lucide-react";

const COMPARE_KEY = "romradar_compare_ids_v1";

export function getCompareIds(): number[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(COMPARE_KEY);
    return raw ? (JSON.parse(raw) as number[]) : [];
  } catch {
    return [];
  }
}

export function toggleCompareId(id: number): number[] {
  const current = getCompareIds();
  const next = current.includes(id)
    ? current.filter((x) => x !== id)
    : current.length < 4
    ? [...current, id]
    : current;
  localStorage.setItem(COMPARE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("romradar_compare_change"));
  return next;
}

export function CompareFloatingBar() {
  const [ids, setIds] = useState<number[]>([]);

  useEffect(() => {
    setIds(getCompareIds());
    const handler = () => setIds(getCompareIds());
    window.addEventListener("romradar_compare_change", handler);
    return () => window.removeEventListener("romradar_compare_change", handler);
  }, []);

  if (ids.length === 0) return null;

  const clear = () => {
    localStorage.setItem(COMPARE_KEY, "[]");
    setIds([]);
    window.dispatchEvent(new Event("romradar_compare_change"));
  };

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-[#121821]/95 border border-emerald-500/40 shadow-2xl backdrop-blur-md text-xs">
      <GitCompare className="w-4 h-4 text-emerald-400" />
      <span className="text-slate-200 font-medium">
        {ids.length} ROM{ids.length > 1 ? "s" : ""} selected
      </span>
      <Link
        href={`/compare?ids=${ids.join(",")}`}
        className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold transition"
      >
        Compare Now →
      </Link>
      <button
        onClick={clear}
        aria-label="Clear compare selection"
        className="p-1 text-slate-400 hover:text-white cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
