"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Smartphone,
  Layers,
  Bookmark,
  PlusCircle,
  Search,
  Menu,
  X,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";

const NAV_ITEMS = [
  { href: "/custom-roms", label: "Custom ROMs", icon: Layers },
  { href: "/devices", label: "Devices", icon: Smartphone },
  { href: "/bookmarks", label: "Bookmarks", icon: Bookmark },
  { href: "/submit", label: "Submit", icon: PlusCircle },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = q.trim();
    if (!trimmed) {
      router.push("/roms");
      return;
    }
    router.push(`/roms?q=${encodeURIComponent(trimmed)}`);
    setOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        <Link
          href="/"
          className="flex items-center gap-2 font-bold text-lg tracking-tight text-[var(--text)] min-h-[44px] shrink-0"
        >
          <span className="w-8 h-8 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center text-sm font-extrabold">
            R
          </span>
          <span>
            ROM<span className="text-[var(--accent-text)]">Radar</span>
          </span>
        </Link>

        <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-xs">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search ROM or codename..."
              aria-label="Search ROM or codename"
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]"
            />
          </div>
        </form>

        <nav className="hidden md:flex items-center gap-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(href + "/");
            return (
              <Link
                key={href}
                href={href}
                className={`min-h-[44px] px-3 rounded-xl text-sm font-medium flex items-center gap-1.5 transition-colors ${
                  active
                    ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-muted)]"
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </Link>
            );
          })}
          <ThemeToggle />
        </nav>

        <div className="flex md:hidden items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-label="Toggle navigation menu"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] cursor-pointer"
          >
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="md:hidden border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 space-y-2">
          <form onSubmit={handleSearch}>
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search ROM or codename..."
                aria-label="Search ROM or codename"
                className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] text-sm text-[var(--text)]"
              />
            </div>
          </form>
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className={`min-h-[44px] px-3 rounded-xl text-sm font-medium flex items-center gap-2 ${
                  active
                    ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "text-[var(--text)] hover:bg-[var(--surface-muted)]"
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
}
