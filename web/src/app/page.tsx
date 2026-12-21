import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  brands,
  deviceRoms,
  devices,
  releases,
  romProjects,
} from "@/db/schema";
import { PhoneFinder } from "@/components/PhoneFinder";
import { RomCard, RomCardItem } from "@/components/RomCard";
import { RomPickerHelper } from "@/components/RomPickerHelper";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [latestRows, deviceRows, romRows] = await Promise.all([
    db
      .select({
        releaseId: releases.id,
        romName: romProjects.name,
        romSlug: romProjects.slug,
        deviceName: devices.name,
        deviceCodename: devices.codename,
        brandName: brands.name,
        androidVersion: releases.androidVersion,
        romVersion: releases.romVersion,
        buildDate: releases.buildDate,
        variant: releases.variant,
        officialStatus: deviceRoms.officialStatus,
        lifecycleStatus: deviceRoms.lifecycleStatus,
        verificationStatus: releases.verificationStatus,
        screenshotCount: sql<number>`coalesce(jsonb_array_length(${releases.screenshots}), 0)`,
      })
      .from(releases)
      .innerJoin(deviceRoms, eq(releases.deviceRomId, deviceRoms.id))
      .innerJoin(devices, eq(deviceRoms.deviceId, devices.id))
      .innerJoin(brands, eq(devices.brandId, brands.id))
      .innerJoin(romProjects, eq(deviceRoms.romProjectId, romProjects.id))
      .where(
        and(
          inArray(releases.verificationStatus, ["auto_published", "verified"]),
          eq(releases.isLatest, true),
          ne(romProjects.status, "candidate")
        )
      )
      .orderBy(
        desc(sql`COALESCE(${releases.buildDate}, '0000-00-00')`),
        desc(releases.releaseDate)
      )
      .limit(6),

    db
      .select({
        id: devices.id,
        name: devices.name,
        codename: devices.codename,
        brandName: brands.name,
        aliases: devices.aliases,
        marketingNames: devices.marketingNames,
        romCount: sql<number>`count(distinct case when ${releases.id} is not null then ${deviceRoms.romProjectId} end)::int`,
      })
      .from(devices)
      .innerJoin(brands, eq(devices.brandId, brands.id))
      .leftJoin(deviceRoms, eq(deviceRoms.deviceId, devices.id))
      .leftJoin(
        releases,
        and(
          eq(releases.deviceRomId, deviceRoms.id),
          inArray(releases.verificationStatus, ["auto_published", "verified"])
        )
      )
      .groupBy(devices.id, brands.id)
      .having(sql`count(distinct ${releases.id}) > 0`)
      .orderBy(desc(sql`count(distinct case when ${releases.id} is not null then ${deviceRoms.romProjectId} end)`))
      .limit(20),

    db
      .select({
        id: romProjects.id,
        name: romProjects.name,
        slug: romProjects.slug,
        logoUrl: romProjects.logoUrl,
        status: romProjects.status,
        tags: romProjects.tags,
        deviceCount: sql<number>`count(distinct ${deviceRoms.deviceId})::int`,
      })
      .from(romProjects)
      .leftJoin(deviceRoms, eq(deviceRoms.romProjectId, romProjects.id))
      .where(ne(romProjects.status, "candidate"))
      .groupBy(romProjects.id)
      .orderBy(desc(sql`count(distinct ${deviceRoms.deviceId})`), romProjects.name),
  ]);

  const latestItems: RomCardItem[] = latestRows.map((r) => ({
    ...r,
    maintainerName: null,
  }));

  const popularDevices = deviceRows.slice(0, 8);
  const topRoms = romRows.slice(0, 12);

  return (
    <div className="space-y-12">
      {/* Hero + Phone Finder */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-10 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text)]">
              Every Custom ROM for Your Phone, Verified.
            </h1>
            <p className="text-base text-[var(--text-muted)]">
              Search verified Android custom ROMs, recovery links, and release history across original maintainer sources.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <span className="px-3 py-1.5 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--text)]">
              {deviceRows.length}+ Top Devices
            </span>
            <span className="px-3 py-1.5 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--accent-text)]">
              {romRows.length} Custom ROMs
            </span>
            <span className="px-3 py-1.5 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--text-muted)]">
              Auto-Checked Links
            </span>
          </div>
        </div>

        <PhoneFinder initialDevices={deviceRows} />

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border)] text-xs">
          <span className="text-[var(--text-muted)] font-medium mr-1">Quick paths:</span>
          <Link
            href="/roms?official=official"
            className="min-h-[36px] px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] hover:border-[var(--accent)] text-[var(--text)] font-medium inline-flex items-center transition-colors"
          >
            Official Builds
          </Link>
          <Link
            href="/roms?android=16"
            className="min-h-[36px] px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] hover:border-[var(--accent)] text-[var(--text)] font-medium inline-flex items-center transition-colors"
          >
            Android 16
          </Link>
          <Link
            href="/devices"
            className="min-h-[36px] px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] hover:border-[var(--accent)] text-[var(--text)] font-medium inline-flex items-center transition-colors"
          >
            Popular Devices
          </Link>
          <Link
            href="/submit"
            className="min-h-[36px] px-3 py-1.5 rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/10 hover:bg-[var(--accent)]/20 text-[var(--accent-text)] font-semibold inline-flex items-center transition-colors"
          >
            Submit a ROM
          </Link>
        </div>
      </section>

      {/* Latest Builds */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-[var(--text)]">Latest Builds</h2>
            <p className="text-sm text-[var(--text-muted)]">Recently verified releases sorted by build date</p>
          </div>
          <Link
            href="/roms"
            className="min-h-[44px] inline-flex items-center gap-1 text-sm font-semibold text-[var(--accent-text)] hover:underline"
          >
            View all <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        {latestItems.length === 0 ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--text-muted)]">
            No builds found yet.{" "}
            <Link href="/devices" className="text-[var(--accent-text)] font-medium hover:underline">
              Browse supported devices →
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {latestItems.map((item) => (
              <RomCard key={item.releaseId} item={item} />
            ))}
          </div>
        )}
      </section>

      {/* Popular Devices */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-[var(--text)]">Popular Devices</h2>
          <Link
            href="/devices"
            className="min-h-[44px] inline-flex items-center gap-1 text-sm font-semibold text-[var(--accent-text)] hover:underline"
          >
            All devices <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {popularDevices.map((d) => (
            <Link
              key={d.id}
              href={`/devices/${d.codename}`}
              className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] p-4 flex items-center justify-between transition-colors"
            >
              <div>
                <div className="font-semibold text-sm text-[var(--text)]">
                  {d.name.toLowerCase().startsWith(d.brandName.toLowerCase())
                    ? d.name
                    : `${d.brandName} ${d.name}`}
                </div>
                <div className="text-xs text-[var(--text-muted)]">{d.codename}</div>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--surface-muted)] text-[var(--accent-text)]">
                {d.romCount}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Custom ROMs Directory Preview */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-[var(--text)]">Custom ROMs</h2>
          <Link
            href="/custom-roms"
            className="min-h-[44px] inline-flex items-center gap-1 text-sm font-semibold text-[var(--accent-text)] hover:underline"
          >
            All ROMs ({romRows.length}) <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {topRoms.map((rom) => {
            const initials = rom.name
              .replace(/[^a-zA-Z0-9 ]/g, "")
              .split(" ")
              .filter(Boolean)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase() ?? "")
              .join("") || "RM";
            return (
              <Link
                key={rom.id}
                href={`/custom-roms/${rom.slug}`}
                className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] p-4 flex items-center justify-between gap-3 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--accent-text)] font-bold text-sm flex items-center justify-center shrink-0">
                    {initials}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[var(--text)] truncate">{rom.name}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {rom.deviceCount} device{rom.deviceCount === 1 ? "" : "s"}
                    </div>
                  </div>
                </div>
                <span
                  className={`text-[11px] font-medium uppercase px-2.5 py-0.5 rounded-full border shrink-0 ${
                    rom.status === "active"
                      ? "border-[var(--accent)]/30 bg-[var(--accent)]/10 text-[var(--accent-text)]"
                      : "border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)]"
                  }`}
                >
                  {rom.status}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Which ROM should I pick? */}
      <RomPickerHelper projects={romRows} />

      {/* Flashing Guides */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-[var(--accent-text)]" />
          <h2 className="text-xl font-bold text-[var(--text)]">Flashing Guides</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
          {[
            ["/guides/unlock-bootloader", "Unlock Bootloader"],
            ["/guides/install-recovery", "Install Custom Recovery"],
            ["/guides/flash-a-rom", "Flash a Custom ROM"],
            ["/guides/gapps", "GApps vs Vanilla Guide"],
          ].map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] hover:border-[var(--accent)] px-4 py-3 font-medium text-[var(--text)] flex items-center justify-between transition-colors"
            >
              <span>{label}</span>
              <ArrowRight className="w-4 h-4 text-[var(--accent-text)]" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
