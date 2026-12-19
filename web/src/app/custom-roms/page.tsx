import Link from "next/link";
import { desc, eq, inArray, ne, sql } from "drizzle-orm";
import { ExternalLink, Layers } from "lucide-react";
import { db } from "@/db";
import { deviceRoms, devices, releases, romProjects } from "@/db/schema";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Custom ROMs Directory — ROMRadar",
  description: "Browse all tracked Android custom ROM projects, official sites, and supported devices.",
};

export default async function CustomRomsPage() {
  const [projects, recentBuilds] = await Promise.all([
    db
      .select({
        id: romProjects.id,
        name: romProjects.name,
        slug: romProjects.slug,
        description: romProjects.description,
        websiteUrl: romProjects.websiteUrl,
        status: romProjects.status,
        supportedBrandsOnly: romProjects.supportedBrandsOnly,
        deviceCount: sql<number>`count(distinct ${deviceRoms.deviceId})::int`,
      })
      .from(romProjects)
      .leftJoin(deviceRoms, eq(deviceRoms.romProjectId, romProjects.id))
      .where(ne(romProjects.status, "candidate"))
      .groupBy(romProjects.id)
      .orderBy(desc(sql`count(distinct ${deviceRoms.deviceId})`), romProjects.name),

    db
      .select({
        releaseId: releases.id,
        romName: romProjects.name,
        romVersion: releases.romVersion,
        codename: devices.codename,
        buildDate: releases.buildDate,
      })
      .from(releases)
      .innerJoin(deviceRoms, eq(releases.deviceRomId, deviceRoms.id))
      .innerJoin(devices, eq(deviceRoms.deviceId, devices.id))
      .innerJoin(romProjects, eq(deviceRoms.romProjectId, romProjects.id))
      .where(inArray(releases.verificationStatus, ["auto_published", "verified"]))
      .orderBy(desc(releases.releaseDate))
      .limit(6),
  ]);

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold text-[var(--text)] flex items-center gap-2.5">
          <Layers className="w-7 h-7 text-[var(--accent-text)]" />
          Custom ROMs Directory
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          {projects.length} tracked ROM projects with official links, status badges, and supported device counts.
        </p>
      </div>

      {/* Recently updated strip */}
      {recentBuilds.length > 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Recently Updated
          </div>
          <div className="flex flex-wrap gap-2">
            {recentBuilds.map((b) => (
              <Link
                key={b.releaseId}
                href={`/roms/${b.releaseId}`}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] transition-colors"
              >
                <span className="font-semibold">{b.romName}</span>
                <span>{b.romVersion ?? ""}</span>
                <span className="text-[var(--accent-text)]">({b.codename})</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {projects.map((p) => {
          const initials =
            p.name
              .replace(/[^a-zA-Z0-9 ]/g, "")
              .split(" ")
              .filter(Boolean)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase() ?? "")
              .join("") || "RM";

          return (
            <article
              key={p.id}
              id={p.slug}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-11 h-11 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--accent-text)] font-bold text-sm flex items-center justify-center shrink-0">
                      {initials}
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-bold text-base text-[var(--text)] truncate">{p.name}</h2>
                      <div className="text-xs text-[var(--text-muted)]">
                        {p.deviceCount} device{p.deviceCount === 1 ? "" : "s"} with builds
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-medium uppercase px-2.5 py-0.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)] shrink-0">
                    {p.status}
                  </span>
                </div>

                {p.description && (
                  <p className="text-sm text-[var(--text-muted)] line-clamp-3">{p.description}</p>
                )}
                {p.supportedBrandsOnly && p.supportedBrandsOnly.length > 0 && (
                  <p className="text-xs text-amber-600 dark:text-amber-300">
                    Hardware requirement: {p.supportedBrandsOnly.join(" / ")} only
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between gap-2 text-xs">
                <Link
                  href={`/roms?q=${encodeURIComponent(p.name)}`}
                  className="min-h-[44px] inline-flex items-center font-semibold text-[var(--accent-text)] hover:underline"
                >
                  View Builds →
                </Link>
                {p.websiteUrl && (
                  <a
                    href={p.websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[44px] inline-flex items-center gap-1 text-[var(--text-muted)] hover:text-[var(--text)]"
                  >
                    Official Site <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
