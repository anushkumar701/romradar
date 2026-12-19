import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { deviceRoms, devices, releases, romProjects } from "@/db/schema";
import RomDetailClient from "./RomDetailClient";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const relId = Number(id);
  if (Number.isInteger(relId) && relId > 0) {
    try {
      const [row] = await db
        .select({
          romName: romProjects.name,
          romVersion: releases.romVersion,
          androidVersion: releases.androidVersion,
          deviceName: devices.name,
          codename: devices.codename,
        })
        .from(releases)
        .innerJoin(deviceRoms, eq(releases.deviceRomId, deviceRoms.id))
        .innerJoin(devices, eq(deviceRoms.deviceId, devices.id))
        .innerJoin(romProjects, eq(deviceRoms.romProjectId, romProjects.id))
        .where(eq(releases.id, relId))
        .limit(1);

      if (row) {
        const title = `${row.romName} ${row.romVersion ?? ""} for ${row.deviceName} (${row.codename}) — ROMRadar`.trim();
        const description = `${row.romName} ${row.romVersion ?? ""} (Android ${row.androidVersion ?? "?"}) for ${row.deviceName} (${row.codename}) — verified links, changelog & release history.`;
        return {
          title,
          description,
          openGraph: { title, description, type: "article" },
        };
      }
    } catch {
      // Fallback metadata
    }
  }
  return {
    title: `ROM Release #${id} — ROMRadar`,
    description: "Verified Android custom ROM release details on ROMRadar.",
  };
}

export default function RomDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <RomDetailClient params={params} />;
}
