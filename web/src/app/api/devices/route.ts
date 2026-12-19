import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { brands, devices, deviceRoms, romProjects } from "@/db/schema";
import { eq, ilike, isNotNull, or, sql } from "drizzle-orm";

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
      romCount: sql<number>`count(distinct ${deviceRoms.id})::int`,
    })
    .from(devices)
    .innerJoin(brands, eq(devices.brandId, brands.id))
    .leftJoin(deviceRoms, eq(deviceRoms.deviceId, devices.id))
    .where(
      q
        ? or(
            ilike(devices.name, `%${q}%`),
            ilike(devices.codename, `%${q}%`),
            sql`${devices.aliases}::text ilike ${`%${q}%`}`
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
  if (searchParams.get("includeUnavailable") === "true" && rows.length > 0) {
    const targetBrand = rows[0].brandName;
    const limited = await db
      .select({
        id: romProjects.id,
        name: romProjects.name,
        slug: romProjects.slug,
        supportedBrandsOnly: romProjects.supportedBrandsOnly,
      })
      .from(romProjects)
      .where(isNotNull(romProjects.supportedBrandsOnly));

    unavailableRoms = limited
      .filter(
        (r) =>
          Array.isArray(r.supportedBrandsOnly) &&
          r.supportedBrandsOnly.length > 0 &&
          !r.supportedBrandsOnly.some(
            (b) => b.toLowerCase() === targetBrand.toLowerCase()
          )
      )
      .map((r) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        reason: `${(r.supportedBrandsOnly ?? []).join(" / ")} devices only`,
      }));
  }

  return NextResponse.json({ devices: rows, brands: allBrands, unavailableRoms });
}
