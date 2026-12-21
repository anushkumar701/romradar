import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { brands, devices, deviceRoms, romProjects } from "@/db/schema";
import { eq, ilike, ne, or, sql } from "drizzle-orm";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim();
  const brandSlug = searchParams.get("brand")?.trim();

  const rows = await db
    .select({
      id: devices.id,
      name: devices.name,
      codename: devices.codename,
      aliases: devices.aliases,
      marketingNames: devices.marketingNames,
      preflash: devices.preflash,
      unifiedGroupId: devices.unifiedGroupId,
      soc: devices.soc,
      displayInfo: devices.displayInfo,
      brandId: brands.id,
      brandName: brands.name,
      brandSlug: brands.slug,
      romCount: sql<number>`(
        SELECT COUNT(DISTINCT dr2.rom_project_id)::int
        FROM device_roms dr2
        JOIN releases r2 ON r2.device_rom_id = dr2.id
        WHERE dr2.device_id = ${devices.id}
          AND r2.verification_status IN ('auto_published', 'verified')
      )`,
    })
    .from(devices)
    .innerJoin(brands, eq(devices.brandId, brands.id))
    .leftJoin(deviceRoms, eq(deviceRoms.deviceId, devices.id))
    .where(
      q
        ? or(
            ilike(devices.name, `%${q}%`),
            ilike(devices.codename, `%${q}%`),
            sql`${devices.aliases}::text ilike ${`%${q}%`}`,
            sql`${devices.marketingNames}::text ilike ${`%${q}%`}`
          )
        : brandSlug
        ? eq(brands.slug, brandSlug)
        : undefined
    )
    .groupBy(devices.id, brands.id);

  const allBrands = await db.select().from(brands);

  let unavailableRoms: Array<{
    id: number;
    name: string;
    slug: string;
    reason: string;
  }> = [];
  let notFoundRoms: Array<{
    id: number;
    name: string;
    slug: string;
    websiteUrl: string | null;
  }> = [];

  if (searchParams.get("includeUnavailable") === "true" && rows.length > 0) {
    const targetDevice = rows[0];
    const targetBrand = targetDevice.brandName;
    const [allProjects, builtForDevice] = await Promise.all([
      db
        .select({
          id: romProjects.id,
          name: romProjects.name,
          slug: romProjects.slug,
          websiteUrl: romProjects.websiteUrl,
          supportedBrandsOnly: romProjects.supportedBrandsOnly,
        })
        .from(romProjects)
        .where(ne(romProjects.status, "candidate")),
      db
        .select({ romProjectId: deviceRoms.romProjectId })
        .from(deviceRoms)
        .where(eq(deviceRoms.deviceId, targetDevice.id)),
    ]);

    const builtSet = new Set(builtForDevice.map((b) => b.romProjectId));

    for (const r of allProjects) {
      const restricted =
        Array.isArray(r.supportedBrandsOnly) &&
        r.supportedBrandsOnly.length > 0 &&
        !r.supportedBrandsOnly.some(
          (b) => b.toLowerCase() === targetBrand.toLowerCase()
        );
      if (restricted) {
        unavailableRoms.push({
          id: r.id,
          name: r.name,
          slug: r.slug,
          reason: `${(r.supportedBrandsOnly ?? []).join(" / ")} devices only`,
        });
      } else if (!builtSet.has(r.id)) {
        notFoundRoms.push({
          id: r.id,
          name: r.name,
          slug: r.slug,
          websiteUrl: r.websiteUrl,
        });
      }
    }
  }

  const includeEmpty = searchParams.get("includeEmpty") === "true";
  const visibleDevices = (includeEmpty ? rows : rows.filter((r) => r.romCount > 0)).sort(
    (a, b) => b.romCount - a.romCount || a.name.localeCompare(b.name)
  );

  const activeBrandIds = new Set(visibleDevices.map((d) => d.brandId));
  const visibleBrands = includeEmpty
    ? allBrands
    : allBrands.filter((b) => activeBrandIds.has(b.id)).sort((a, b) => a.name.localeCompare(b.name));

  return NextResponse.json({
    devices: visibleDevices,
    totalCount: visibleDevices.length,
    brands: visibleBrands,
    unavailableRoms,
    notFoundRoms,
  });
}
