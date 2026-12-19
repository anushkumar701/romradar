import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/db";
import { sourceDevices, sources } from "@/db/schema";
import { adminSourceSchema } from "@/lib/validators";
import { desc, eq } from "drizzle-orm";

const patchSourceSchema = z
  .object({
    id: z.coerce.number().int().positive(),
    isActive: z.boolean().optional(),
    reliabilityScore: z.number().int().min(0).max(100).optional(),
  })
  .refine(
    (d) => typeof d.isActive === "boolean" || typeof d.reliabilityScore === "number",
    { message: "At least one field (isActive or reliabilityScore) must be provided" }
  );

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await db.select().from(sources).orderBy(desc(sources.createdAt));
  return NextResponse.json({ sources: rows });
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = adminSourceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const [created] = await db
      .insert(sources)
      .values({
        type: parsed.data.type,
        name: parsed.data.name,
        url: parsed.data.url,
        externalId: parsed.data.externalId ?? null,
        reliabilityScore: parsed.data.reliabilityScore,
        discoveryMethod: "manual",
      })
      .returning();

    if (parsed.data.deviceId) {
      await db
        .insert(sourceDevices)
        .values({ sourceId: created.id, deviceId: parsed.data.deviceId })
        .onConflictDoNothing();
    }

    return NextResponse.json({ ok: true, source: created }, { status: 201 });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "23505") {
      return NextResponse.json({ error: "Source URL already exists" }, { status: 409 });
    }
    return NextResponse.json({ error: "Failed to create source" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchSourceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  if (typeof parsed.data.isActive === "boolean") updates.isActive = parsed.data.isActive;
  if (typeof parsed.data.reliabilityScore === "number") {
    updates.reliabilityScore = parsed.data.reliabilityScore;
  }

  const [updated] = await db
    .update(sources)
    .set(updates)
    .where(eq(sources.id, parsed.data.id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Source not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, source: updated });
}
