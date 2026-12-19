"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Smartphone,
  Layers,
  GitCompare,
  Bookmark,
  Bell,
  PlusCircle,
  Shield,
  Menu,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/roms", label: "Explore ROMs", icon: Layers },
  { href: "/devices", label: "Devices", icon: Smartphone },
  { href: "/compare", label: "Compare", icon: GitCompare },
  { href: "/bookmarks", label: "Bookmarks", icon: Bookmark },
  { href: "/subscribe", label: "Alerts", icon: Bell },
  { href: "/submit", label: "Submit", icon: PlusCircle },
];

export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#0b0f14]/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold">
            R
          </div>
          <div>
            <span className="font-bold text-lg tracking-tight text-white group-hover:text-emerald-400 transition">
              ROMRadar
            </span>
            <span className="hidden sm:inline-block ml-2 text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              Beta
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition ${
                  active
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })}
          <Link
            href="/admin"
            className="ml-2 flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-400 hover:text-emerald-300 hover:bg-slate-800/60 transition"
          >
            <Shield className="w-4 h-4" />
            Admin
          </Link>
        </nav>

        <button
          onClick={() => setOpen(!open)}
          className="md:hidden p-2 rounded-xl text-slate-300 hover:bg-slate-800"
          aria-label="Toggle navigation"
        >
          {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {open && (
        <div className="md:hidden border-t border-slate-800 bg-[#121821] px-4 py-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm text-slate-200 hover:bg-slate-800"
              >
                <Icon className="w-4 h-4 text-emerald-400" />
                {item.label}
              </Link>
            );
          })}
          <Link
            href="/admin"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm text-slate-400 hover:bg-slate-800"
          >
            <Shield className="w-4 h-4" />
            Admin Dashboard
          </Link>
        </div>
      )}
    </header>
  );
}
