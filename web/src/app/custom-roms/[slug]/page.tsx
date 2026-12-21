import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { ExternalLink, Cpu, Image as ImageIcon } from "lucide-react";
import { db } from "@/db";
import {
  brands,
  deviceRoms,
  devices,
  fieldProvenance,
  releases,
  romProjectMedia,
  romProjects,
} from "@/db/schema";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [proj] = await db
    .select({ name: romProjects.name, description: romProjects.description })
    .from(romProjects)
    .where(eq(romProjects.slug, slug))
    .limit(1);

  if (!proj) {
    return { title: "Custom ROM Not Found — ROMRadar" };
  }
  const title = `${proj.name} Custom ROM — Supported Devices & Builds | ROMRadar`;
  const description =
    proj.description ?? `Explore verified ${proj.name} builds and supported Android devices on ROMRadar.`;
  return { title, description, openGraph: { title, description, type: "website" } };
}

export default async function CustomRomDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [proj] = await db
    .select()
    .from(romProjects)
    .where(eq(romProjects.slug, slug))
    .limit(1);

  if (!proj || proj.status === "candidate") {
    notFound();
  }

  const [media, deviceBuilds, provenanceRows] = await Promise.all([
    db
      .select()
      .from(romProjectMedia)
      .where(eq(romProjectMedia.romProjectId, proj.id))
      .orderBy(asc(romProjectMedia.sortOrder)),
    db
      .select({
        releaseId: releases.id,
        romVersion: releases.romVersion,
        androidVersion: releases.androidVersion,
        buildDate: releases.buildDate,
        officialStatus: deviceRoms.officialStatus,
        deviceName: devices.name,
        codename: devices.codename,
        brandName: brands.name,
      })
      .from(releases)
      .innerJoin(deviceRoms, eq(releases.deviceRomId, deviceRoms.id))
      .innerJoin(devices, eq(deviceRoms.deviceId, devices.id))
      .innerJoin(brands, eq(devices.brandId, brands.id))
      .where(
        and(
          eq(deviceRoms.romProjectId, proj.id),
          eq(releases.isLatest, true),
          inArray(releases.verificationStatus, ["auto_published", "verified"])
        )
      )
      .orderBy(desc(releases.releaseDate)),
    db
      .select()
      .from(fieldProvenance)
      .where(
        and(
          eq(fieldProvenance.entityType, "rom_project"),
          eq(fieldProvenance.entityId, proj.id),
          eq(fieldProvenance.status, "active")
        )
      ),
  ]);

  const provByField = new Map(provenanceRows.map((p) => [p.field, p]));
  const descProv = provByField.get("description");
  const displayDesc =
    proj.description ||
    (typeof descProv?.value === "string" ? descProv.value : null);
  const descDays = descProv?.fetchedAt
    ? Math.max(0, Math.floor((Date.now() - new Date(descProv.fetchedAt).getTime()) / 86400000))
    : null;

  const initials =
    proj.name
      .replace(/[^a-zA-Z0-9 ]/g, "")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "RM";

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="w-14 h-14 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--accent-text)] font-bold text-lg flex items-center justify-center shrink-0">
              {initials}
            </span>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text)]">{proj.name}</h1>
                <span className="text-xs font-semibold uppercase px-2.5 py-0.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]">
                  {proj.status}
                </span>
              </div>
              {proj.lastCheckedAt && (
                <p className="text-xs text-[var(--text-muted)]">
                  Last checked {new Date(proj.lastCheckedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {proj.websiteUrl && (
              <a
                href={proj.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold inline-flex items-center gap-1.5"
              >
                Official Website <ExternalLink className="w-4 h-4" />
              </a>
            )}
            {proj.telegramUrl && (
              <a
                href={proj.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)] text-sm font-medium inline-flex items-center gap-1.5"
              >
                Telegram <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>
        </div>

        <div className="pt-2 border-t border-[var(--border)] space-y-1.5 text-sm">
          <p className="text-[var(--text-muted)]">
            {displayDesc || "Not provided by the maintainer."}
          </p>
          {descProv && (
            <p className="text-xs text-[var(--text-muted)]">
              From {descProv.sourceType.replace("_", " ")}, checked{" "}
              {descDays === 0 ? "today" : `${descDays} day${descDays === 1 ? "" : "s"} ago`} ·{" "}
              <a
                href={descProv.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent-text)] hover:underline"
              >
                View source ↗
              </a>
            </p>
          )}
        </div>
        {proj.supportedBrandsOnly && proj.supportedBrandsOnly.length > 0 && (
          <p className="text-xs text-amber-600 dark:text-amber-300">
            Hardware support: {proj.supportedBrandsOnly.join(" / ")} devices only.
          </p>
        )}
      </section>

      {media.length > 0 && (
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-3">
          <h2 className="text-lg font-bold text-[var(--text)] flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-[var(--accent-text)]" />
            ROM Screenshots (UI may differ on your device)
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {media.map((m) => (
              <a
                key={m.id}
                href={m.url}
                target="_blank"
                rel="noopener noreferrer"
                className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={m.url}
                  alt={m.caption ?? `${proj.name} screenshot`}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-full h-44 object-cover"
                />
              </a>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[var(--text)]">
          Devices with {proj.name} Builds ({deviceBuilds.length})
        </h2>
        {deviceBuilds.length === 0 ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--text-muted)]">
            No builds found yet for {proj.name}.{" "}
            {proj.websiteUrl && (
              <a
                href={proj.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent-text)] font-medium hover:underline"
              >
                Check {proj.name}&apos;s official website →
              </a>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {deviceBuilds.map((b) => (
              <Link
                key={b.releaseId}
                href={`/roms/${b.releaseId}`}
                className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] p-4 flex items-center justify-between transition-colors"
              >
                <div>
                  <div className="font-semibold text-sm text-[var(--text)] flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                    {b.deviceName} ({b.codename})
                  </div>
                  <div className="text-xs text-[var(--text-muted)] mt-0.5">
                    {b.romVersion ?? "Latest"} • Android {b.androidVersion ?? "?"} •{" "}
                    {b.officialStatus}
                  </div>
                </div>
                <span className="text-xs font-semibold text-[var(--accent-text)]">View →</span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
