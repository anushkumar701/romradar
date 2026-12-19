import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  categories,
  deviceRoms,
  devices,
  maintainers,
  releases,
  romProjectCategories,
  romProjects,
} from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const idsParam = searchParams.get("ids") ?? "";
  const ids = idsParam
    .split(",")
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 4);

  if (ids.length === 0) {
    return NextResponse.json({ items: [] });
  }

  const rows = await db
    .select({
      release: releases,
      deviceRom: deviceRoms,
      device: devices,
      romProject: romProjects,
      maintainer: maintainers,
    })
    .from(releases)
    .innerJoin(deviceRoms, eq(releases.deviceRomId, deviceRoms.id))
    .innerJoin(devices, eq(deviceRoms.deviceId, devices.id))
    .innerJoin(romProjects, eq(deviceRoms.romProjectId, romProjects.id))
    .leftJoin(maintainers, eq(deviceRoms.maintainerId, maintainers.id))
    .where(
      and(
        inArray(releases.id, ids),
        inArray(releases.verificationStatus, ["auto_published", "verified"])
      )
    );

  const romIds = [...new Set(rows.map((r) => r.romProject.id))];
  const catMap: Record<number, string[]> = {};
  if (romIds.length > 0) {
    const catRows = await db
      .select({
        romProjectId: romProjectCategories.romProjectId,
        name: categories.name,
      })
      .from(romProjectCategories)
      .innerJoin(categories, eq(romProjectCategories.categoryId, categories.id))
      .where(inArray(romProjectCategories.romProjectId, romIds));
    for (const c of catRows) {
      if (!catMap[c.romProjectId]) catMap[c.romProjectId] = [];
      catMap[c.romProjectId].push(c.name);
    }
  }

  return NextResponse.json({
    items: rows.map((r) => ({
      ...r,
      categories: catMap[r.romProject.id] ?? [],
    })),
  });
}
