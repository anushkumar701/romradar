import type { Metadata } from "next";
import { eq, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { brands, devices } from "@/db/schema";
import DeviceDetailClient from "./DeviceDetailClient";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ codename: string }>;
}): Promise<Metadata> {
  const { codename } = await params;
  const code = codename.trim().toLowerCase();
  try {
    const [dev] = await db
      .select({ name: devices.name, codename: devices.codename, brandName: brands.name })
      .from(devices)
      .innerJoin(brands, eq(devices.brandId, brands.id))
      .where(or(eq(devices.codename, code), sql`${devices.aliases}::jsonb ? ${code}`))
      .limit(1);

    if (dev) {
      const title = `${dev.name} (${dev.codename}) Custom ROMs — ROMRadar`;
      const description = `Download verified custom ROMs, recovery links, and release history for ${dev.brandName} ${dev.name} (${dev.codename}).`;
      return {
        title,
        description,
        openGraph: { title, description, type: "website" },
      };
    }
  } catch {
    // Fallback metadata if DB unavailable at build time
  }
  return {
    title: `${codename} Custom ROMs — ROMRadar`,
    description: `Verified custom ROM releases for ${codename} on ROMRadar.`,
  };
}

export default function DeviceDetailPage({
  params,
}: {
  params: Promise<{ codename: string }>;
}) {
  return <DeviceDetailClient params={params} />;
}
