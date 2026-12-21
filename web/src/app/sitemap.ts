import type { MetadataRoute } from "next";
import { and, desc, eq, exists, inArray } from "drizzle-orm";
import { db } from "@/db";
import { deviceRoms, devices, releases } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://romradar.vercel.app"
  ).replace(/\/$/, "");

  const entries: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, changeFrequency: "hourly", priority: 1.0 },
    { url: `${baseUrl}/devices`, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/custom-roms`, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/roms`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${baseUrl}/guides/unlock-bootloader`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/guides/install-recovery`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/guides/flash-a-rom`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/guides/gapps`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/submit`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/subscribe`, changeFrequency: "monthly", priority: 0.5 },
  ];

  try {
    const [allDevices, latestReleases] = await Promise.all([
      db
        .select({ codename: devices.codename })
        .from(devices)
        .where(
          exists(
            db
              .select({ id: releases.id })
              .from(releases)
              .innerJoin(deviceRoms, eq(releases.deviceRomId, deviceRoms.id))
              .where(
                and(
                  eq(deviceRoms.deviceId, devices.id),
                  inArray(releases.verificationStatus, ["auto_published", "verified"])
                )
              )
          )
        ),
      db
        .select({ id: releases.id, updatedAt: releases.updatedAt })
        .from(releases)
        .where(inArray(releases.verificationStatus, ["auto_published", "verified"]))
        .orderBy(desc(releases.updatedAt))
        .limit(250),
    ]);

    for (const d of allDevices) {
      entries.push({
        url: `${baseUrl}/devices/${d.codename}`,
        changeFrequency: "daily",
        priority: 0.8,
      });
    }
    for (const r of latestReleases) {
      entries.push({
        url: `${baseUrl}/roms/${r.id}`,
        lastModified: r.updatedAt,
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }
  } catch {
    // Return static entries if DB unavailable
  }

  return entries;
}
