import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { brands, deviceRoms, devices, releases, romProjects } from "@/db/schema";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ codename: string }> }
) {
  const { codename } = await params;
  const code = codename.trim().toLowerCase();

  const [dev] = await db
    .select({
      id: devices.id,
      name: devices.name,
      codename: devices.codename,
      brandName: brands.name,
    })
    .from(devices)
    .innerJoin(brands, eq(devices.brandId, brands.id))
    .where(
      or(
        eq(devices.codename, code),
        sql`${devices.aliases}::jsonb ? ${code}`
      )
    )
    .limit(1);

  if (!dev) {
    return new NextResponse("Device not found", { status: 404 });
  }

  const rows = await db
    .select({
      id: releases.id,
      romName: romProjects.name,
      romVersion: releases.romVersion,
      androidVersion: releases.androidVersion,
      buildDate: releases.buildDate,
      releaseDate: releases.releaseDate,
      officialStatus: deviceRoms.officialStatus,
      variant: releases.variant,
    })
    .from(releases)
    .innerJoin(deviceRoms, eq(releases.deviceRomId, deviceRoms.id))
    .innerJoin(romProjects, eq(deviceRoms.romProjectId, romProjects.id))
    .where(
      and(
        eq(deviceRoms.deviceId, dev.id),
        inArray(releases.verificationStatus, ["auto_published", "verified"])
      )
    )
    .orderBy(desc(releases.releaseDate))
    .limit(30);

  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://romradar.vercel.app"
  ).replace(/\/$/, "");

  const itemsXml = rows
    .map((r) => {
      const title = `${r.romName} ${r.romVersion ?? ""} (${dev.codename})`.trim();
      const link = `${siteUrl}/roms/${r.id}`;
      const pubDate = new Date(r.releaseDate).toUTCString();
      const descText = `Android ${r.androidVersion ?? "?"} • ${r.officialStatus} • ${r.variant}${r.buildDate ? ` • Build ${r.buildDate}` : ""}`;
      return `    <item>
      <title>${escapeXml(title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <description>${escapeXml(descText)}</description>
    </item>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(`${dev.name} (${dev.codename}) Custom ROMs — ROMRadar`)}</title>
    <link>${escapeXml(`${siteUrl}/devices/${dev.codename}`)}</link>
    <description>${escapeXml(`Latest verified custom ROM releases for ${dev.name} (${dev.codename})`)}</description>
${itemsXml}
  </channel>
</rss>`;

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
