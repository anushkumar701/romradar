"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

export interface RomProjectSummary {
  id: number;
  name: string;
  slug: string;
  status: string;
  tags: string[] | null;
}

export function RomPickerHelper({ projects }: { projects: RomProjectSummary[] }) {
  const [priority, setPriority] = useState<"stability" | "features">("stability");
  const [privacy, setPrivacy] = useState(false);
  const [battery, setBattery] = useState(false);

  const taggedProjects = useMemo(
    () => projects.filter((p) => Array.isArray(p.tags) && p.tags.length > 0),
    [projects]
  );

  const matches = useMemo(() => {
    const desired: string[] = [priority];
    if (privacy) desired.push("privacy");
    if (battery) desired.push("battery");

    return taggedProjects
      .map((p) => {
        const tags = p.tags ?? [];
        const score = desired.filter((d) => tags.includes(d)).length;
        return { project: p, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  }, [taggedProjects, priority, privacy, battery]);

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
      <div>
        <h2 className="text-xl font-bold text-[var(--text)]">Which ROM should I pick?</h2>
        <p className="text-sm text-[var(--text-muted)]">
          Filter ROMs by factual project focus tags from <code className="text-xs">data/rom_projects.yml</code>.
        </p>
      </div>

      <div className="flex flex-wrap gap-3 text-sm">
        <div className="flex items-center gap-2">
          <span className="text-[var(--text-muted)]">1. Priority:</span>
          <button
            type="button"
            onClick={() => setPriority("stability")}
            className={`min-h-[44px] px-3.5 rounded-xl border font-medium cursor-pointer transition-colors ${
              priority === "stability"
                ? "bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]"
                : "bg-[var(--surface-muted)] text-[var(--text)] border-[var(--border)]"
            }`}
          >
            Stability
          </button>
          <button
            type="button"
            onClick={() => setPriority("features")}
            className={`min-h-[44px] px-3.5 rounded-xl border font-medium cursor-pointer transition-colors ${
              priority === "features"
                ? "bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]"
                : "bg-[var(--surface-muted)] text-[var(--text)] border-[var(--border)]"
            }`}
          >
            Customization Features
          </button>
        </div>

        <button
          type="button"
          onClick={() => setPrivacy(!privacy)}
          aria-pressed={privacy}
          className={`min-h-[44px] px-3.5 rounded-xl border font-medium cursor-pointer transition-colors ${
            privacy
              ? "bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]"
              : "bg-[var(--surface-muted)] text-[var(--text)] border-[var(--border)]"
          }`}
        >
          2. Privacy-focused
        </button>

        <button
          type="button"
          onClick={() => setBattery(!battery)}
          aria-pressed={battery}
          className={`min-h-[44px] px-3.5 rounded-xl border font-medium cursor-pointer transition-colors ${
            battery
              ? "bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]"
              : "bg-[var(--surface-muted)] text-[var(--text)] border-[var(--border)]"
          }`}
        >
          3. Battery / Lightweight
        </button>
      </div>

      {taggedProjects.length === 0 || matches.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">Tag data not available for this combination.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {matches.map(({ project }) => (
            <Link
              key={project.id}
              href={`/roms?q=${encodeURIComponent(project.name)}`}
              className="min-h-[44px] flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-sm hover:border-[var(--accent)] transition-colors"
            >
              <span className="font-semibold text-[var(--text)]">{project.name}</span>
              <span className="text-xs text-[var(--text-muted)]">
                {(project.tags ?? []).join(", ")}
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
