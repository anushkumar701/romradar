import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  brands,
  brokenLinkReports,
  categories,
  deviceRoms,
  devices,
  maintainers,
  releaseHistory,
  releases,
  romProjectCategories,
  romProjectMedia,
  romProjects,
  sourcePosts,
  sources,
} from "@/db/schema";
import { and, desc, eq, inArray, sql } from "drizzle-orm";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const releaseId = Number(id);
  if (!Number.isInteger(releaseId) || releaseId <= 0) {
    return NextResponse.json({ error: "Invalid release ID" }, { status: 400 });
  }

  const [row] = await db
    .select({
      release: releases,
      deviceRom: deviceRoms,
      device: devices,
      brand: brands,
      romProject: romProjects,
      maintainer: maintainers,
    })
    .from(releases)
    .innerJoin(deviceRoms, eq(releases.deviceRomId, deviceRoms.id))
    .innerJoin(devices, eq(deviceRoms.deviceId, devices.id))
    .innerJoin(brands, eq(devices.brandId, brands.id))
    .innerJoin(romProjects, eq(deviceRoms.romProjectId, romProjects.id))
    .leftJoin(maintainers, eq(deviceRoms.maintainerId, maintainers.id))
    .where(
      and(
        eq(releases.id, releaseId),
        inArray(releases.verificationStatus, ["auto_published", "verified"])
      )
    );

  if (!row) {
    return NextResponse.json({ error: "Release not found" }, { status: 404 });
  }

  const [cats, olderBuilds, postRefs, history, otherRomsRows, otherDevicesRows, [openRepRow], romMediaRows] =
    await Promise.all([
    db
      .select({ name: categories.name, slug: categories.slug })
      .from(romProjectCategories)
      .innerJoin(categories, eq(romProjectCategories.categoryId, categories.id))
      .where(eq(romProjectCategories.romProjectId, row.romProject.id)),
    db
      .select()
      .from(releases)
      .where(
        and(
          eq(releases.deviceRomId, row.deviceRom.id),
          inArray(releases.verificationStatus, ["auto_published", "verified"])
        )
      )
      .orderBy(
        desc(sql`COALESCE(${releases.buildDate}, '0000-00-00')`),
        desc(releases.releaseDate)
      ),
    db
      .select({
        id: sourcePosts.id,
        postUrl: sourcePosts.postUrl,
        rawText: sourcePosts.rawText,
        isDeleted: sourcePosts.isDeleted,
        lastEditedAt: sourcePosts.lastEditedAt,
        fetchedAt: sourcePosts.fetchedAt,
        sourceName: sources.name,
        sourceType: sources.type,
        sourceUrl: sources.url,
        sourceLastCheckedAt: sources.lastCheckedAt,
      })
      .from(sourcePosts)
      .innerJoin(sources, eq(sourcePosts.sourceId, sources.id))
      .where(eq(sourcePosts.releaseId, releaseId)),
    db
      .select()
      .from(releaseHistory)
      .where(eq(releaseHistory.releaseId, releaseId))
      .orderBy(desc(releaseHistory.createdAt)),
    db
      .select({
        releaseId: releases.id,
        romName: romProjects.name,
        romVersion: releases.romVersion,
        androidVersion: releases.androidVersion,
      })
      .from(releases)
      .innerJoin(deviceRoms, eq(releases.deviceRomId, deviceRoms.id))
      .innerJoin(romProjects, eq(deviceRoms.romProjectId, romProjects.id))
      .where(
        and(
          eq(deviceRoms.deviceId, row.device.id),
          eq(releases.isLatest, true),
          inArray(releases.verificationStatus, ["auto_published", "verified"])
        )
      )
      .orderBy(desc(releases.releaseDate))
      .limit(8),
    db
      .select({
        releaseId: releases.id,
        deviceName: devices.name,
        codename: devices.codename,
        romVersion: releases.romVersion,
      })
      .from(releases)
      .innerJoin(deviceRoms, eq(releases.deviceRomId, deviceRoms.id))
      .innerJoin(devices, eq(deviceRoms.deviceId, devices.id))
      .where(
        and(
          eq(deviceRoms.romProjectId, row.romProject.id),
          eq(releases.isLatest, true),
          inArray(releases.verificationStatus, ["auto_published", "verified"])
        )
      )
      .orderBy(desc(releases.releaseDate))
      .limit(8),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(brokenLinkReports)
      .where(
        and(
          eq(brokenLinkReports.releaseId, releaseId),
          eq(brokenLinkReports.status, "open")
        )
      ),
    db
      .select({ url: romProjectMedia.url })
      .from(romProjectMedia)
      .where(eq(romProjectMedia.romProjectId, row.romProject.id))
      .orderBy(romProjectMedia.sortOrder),
  ]);

  return NextResponse.json({
    ...row,
    categories: cats,
    allBuilds: olderBuilds,
    sourceReferences: postRefs,
    history,
    openReportsCount: openRepRow?.count ?? 0,
    romMedia: (romMediaRows ?? []).map((m) => m.url),
    otherRomsForDevice: (otherRomsRows ?? [])
      .filter((r) => r.releaseId !== releaseId)
      .slice(0, 6),
    otherDevicesWithRom: (otherDevicesRows ?? [])
      .filter((d) => d.codename !== row.device.codename)
      .slice(0, 6),
  });
}
