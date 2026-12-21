import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  brands,
  categories,
  deviceRoms,
  devices,
  maintainers,
  releases,
  romProjectCategories,
  romProjectMedia,
  romProjects,
} from "@/db/schema";
import { and, asc, desc, eq, exists, ilike, inArray, ne, or, sql } from "drizzle-orm";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim();
  const codename = searchParams.get("codename")?.trim().toLowerCase();
  const androidVersion = searchParams.get("android")?.trim();
  const officialStatus = searchParams.get("official")?.trim();
  const categorySlug = searchParams.get("category")?.trim();
  const includeOld = searchParams.get("includeOld") === "true";

  const conditions = [
    inArray(releases.verificationStatus, ["auto_published", "verified"]),
    ne(romProjects.status, "candidate"),
  ];

  if (!includeOld) {
    conditions.push(eq(releases.isLatest, true));
  }
  if (codename) {
    conditions.push(
      or(
        eq(devices.codename, codename),
        sql`${devices.aliases}::jsonb ? ${codename}`
      )!
    );
  }
  if (androidVersion) {
    conditions.push(eq(releases.androidVersion, androidVersion));
  }
  if (
    officialStatus === "official" ||
    officialStatus === "unofficial" ||
    officialStatus === "unknown"
  ) {
    conditions.push(eq(deviceRoms.officialStatus, officialStatus));
  }
  if (q) {
    conditions.push(
      or(
        ilike(romProjects.name, `%${q}%`),
        ilike(devices.name, `%${q}%`),
        ilike(devices.codename, `%${q}%`),
        sql`${devices.aliases}::text ilike ${`%${q}%`}`,
        sql`${devices.marketingNames}::text ilike ${`%${q}%`}`
      )!
    );
  }
  if (categorySlug) {
    conditions.push(
      exists(
        db
          .select({ id: romProjectCategories.id })
          .from(romProjectCategories)
          .innerJoin(categories, eq(romProjectCategories.categoryId, categories.id))
          .where(
            and(
              eq(romProjectCategories.romProjectId, romProjects.id),
              eq(categories.slug, categorySlug)
            )
          )
      )
    );
  }

  const rows = await db
    .select({
      releaseId: releases.id,
      androidVersion: releases.androidVersion,
      romVersion: releases.romVersion,
      buildDate: releases.buildDate,
      releaseDate: releases.releaseDate,
      variant: releases.variant,
      downloadUrl: releases.downloadUrl,
      recoveryUrl: releases.recoveryUrl,
      changelogUrl: releases.changelogUrl,
      changelog: releases.changelog,
      screenshots: releases.screenshots,
      sha256: releases.sha256,
      confidenceScore: releases.confidenceScore,
      verificationStatus: releases.verificationStatus,
      lastVerifiedAt: releases.lastVerifiedAt,
      isLatest: releases.isLatest,
      deviceRomId: deviceRoms.id,
      officialStatus: deviceRoms.officialStatus,
      lifecycleStatus: deviceRoms.lifecycleStatus,
      supportedCodenames: deviceRoms.supportedCodenames,
      deviceId: devices.id,
      deviceName: devices.name,
      deviceCodename: devices.codename,
      brandName: brands.name,
      romProjectId: romProjects.id,
      romName: romProjects.name,
      romSlug: romProjects.slug,
      romDescription: romProjects.description,
      maintainerName: maintainers.name,
      maintainerVerified: maintainers.verified,
      screenshotCount: sql<number>`coalesce(jsonb_array_length(${releases.screenshots}), 0)`,
    })
    .from(releases)
    .innerJoin(deviceRoms, eq(releases.deviceRomId, deviceRoms.id))
    .innerJoin(devices, eq(deviceRoms.deviceId, devices.id))
    .innerJoin(brands, eq(devices.brandId, brands.id))
    .innerJoin(romProjects, eq(deviceRoms.romProjectId, romProjects.id))
    .leftJoin(maintainers, eq(deviceRoms.maintainerId, maintainers.id))
    .where(and(...conditions))
    .orderBy(desc(sql`COALESCE(${releases.buildDate}, '0000-00-00')`), desc(releases.releaseDate))
    .limit(100);

  // Attach categories and ROM-level media fallback per romProjectId
  const romIds = [...new Set(rows.map((r) => r.romProjectId))];
  const catMap: Record<number, { name: string; slug: string }[]> = {};
  const mediaMap: Record<number, string[]> = {};
  if (romIds.length > 0) {
    const [catRows, mediaRows] = await Promise.all([
      db
        .select({
          romProjectId: romProjectCategories.romProjectId,
          name: categories.name,
          slug: categories.slug,
        })
        .from(romProjectCategories)
        .innerJoin(categories, eq(romProjectCategories.categoryId, categories.id))
        .where(inArray(romProjectCategories.romProjectId, romIds)),
      db
        .select({
          romProjectId: romProjectMedia.romProjectId,
          url: romProjectMedia.url,
        })
        .from(romProjectMedia)
        .where(inArray(romProjectMedia.romProjectId, romIds))
        .orderBy(asc(romProjectMedia.sortOrder)),
    ]);

    for (const cr of catRows) {
      if (!catMap[cr.romProjectId]) catMap[cr.romProjectId] = [];
      catMap[cr.romProjectId].push({ name: cr.name, slug: cr.slug });
    }
    for (const mr of mediaRows) {
      if (!mediaMap[mr.romProjectId]) mediaMap[mr.romProjectId] = [];
      mediaMap[mr.romProjectId].push(mr.url);
    }
  }

  let enriched = rows.map((r) => {
    const hasOwn = Array.isArray(r.screenshots) && r.screenshots.length > 0;
    const fallback = !hasOwn ? mediaMap[r.romProjectId] ?? [] : [];
    const screenshots = hasOwn ? r.screenshots : fallback;
    return {
      ...r,
      screenshots,
      screenshotCount: screenshots.length,
      isRomFallback: !hasOwn && fallback.length > 0,
      categories: catMap[r.romProjectId] ?? [],
    };
  });

  if (categorySlug) {
    enriched = enriched.filter((r) =>
      r.categories.some((c) => c.slug === categorySlug)
    );
  }

  return NextResponse.json({ releases: enriched });
}
