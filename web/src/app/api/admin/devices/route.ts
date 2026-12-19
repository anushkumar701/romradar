import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/db";
import { brands, devices } from "@/db/schema";
import { adminDeviceSchema } from "@/lib/validators";
import { eq } from "drizzle-orm";

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [allBrands, allDevices] = await Promise.all([
    db.select().from(brands),
    db
      .select({
        device: devices,
        brandName: brands.name,
      })
      .from(devices)
      .innerJoin(brands, eq(devices.brandId, brands.id)),
  ]);

  return NextResponse.json({ brands: allBrands, devices: allDevices });
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = adminDeviceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const [created] = await db
      .insert(devices)
      .values({
        brandId: parsed.data.brandId,
        name: parsed.data.name,
        codename: parsed.data.codename,
        aliases: parsed.data.aliases,
        unifiedGroupId: parsed.data.unifiedGroupId ?? null,
        soc: parsed.data.soc ?? null,
        displayInfo: parsed.data.displayInfo ?? null,
      })
      .returning();

    return NextResponse.json({ ok: true, device: created }, { status: 201 });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "23505") {
      return NextResponse.json({ error: "Device codename already exists" }, { status: 409 });
    }
    if (code === "23503") {
      return NextResponse.json({ error: "Invalid brandId" }, { status: 400 });
    }
    return NextResponse.json({ error: "Failed to create device" }, { status: 500 });
  }
}
