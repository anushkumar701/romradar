import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/db";
import {
  deviceRoms,
  devices,
  releaseHistory,
  releases,
  romProjects,
  sourcePosts,
} from "@/db/schema";
import { desc, eq } from "drizzle-orm";

const patchQueueSchema = z.object({
  releaseId: z.coerce.number().int().positive(),
  verificationStatus: z
    .enum(["auto_published", "pending_review", "verified", "rejected"])
    .optional(),
  officialStatus: z.enum(["official", "unofficial", "unknown"]).optional(),
  lifecycleStatus: z
    .enum(["active", "discontinued", "unmaintained", "unknown"])
    .optional(),
  downloadUrl: z.string().url().nullable().optional(),
  androidVersion: z.string().max(16).nullable().optional(),
  romVersion: z.string().max(64).nullable().optional(),
  verificationNotes: z.string().max(1000).nullable().optional(),
});

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await db
    .select({
      release: releases,
      deviceRom: deviceRoms,
      device: devices,
      romProject: romProjects,
    })
    .from(releases)
    .innerJoin(deviceRoms, eq(releases.deviceRomId, deviceRoms.id))
    .innerJoin(devices, eq(deviceRoms.deviceId, devices.id))
    .innerJoin(romProjects, eq(deviceRoms.romProjectId, romProjects.id))
    .orderBy(desc(releases.createdAt))
    .limit(50);

  return NextResponse.json({ releases: rows });
}

export async function PATCH(req: NextRequest) {
  let admin;
  try {
    admin = await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchQueueSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const {
    releaseId,
    verificationStatus,
    officialStatus,
    lifecycleStatus,
    downloadUrl,
    androidVersion,
    romVersion,
    verificationNotes,
  } = parsed.data;

  const [existing] = await db
    .select()
    .from(releases)
    .where(eq(releases.id, releaseId));
  if (!existing) {
    return NextResponse.json({ error: "Release not found" }, { status: 404 });
  }

  const updates: Record<string, unknown> = {
    updatedAt: new Date(),
  };
  if (verificationStatus) {
    updates.verificationStatus = verificationStatus;
    if (verificationStatus === "verified" || verificationStatus === "auto_published") {
      updates.lastVerifiedAt = new Date();
    }
  }
  if (downloadUrl !== undefined) updates.downloadUrl = downloadUrl;
  if (androidVersion !== undefined) updates.androidVersion = androidVersion;
  if (romVersion !== undefined) updates.romVersion = romVersion;
  if (verificationNotes !== undefined) updates.verificationNotes = verificationNotes;

  const [updated] = await db
    .update(releases)
    .set(updates)
    .where(eq(releases.id, releaseId))
    .returning();

  if (officialStatus || lifecycleStatus) {
    const drUpdates: Record<string, unknown> = { updatedAt: new Date() };
    if (officialStatus) drUpdates.officialStatus = officialStatus;
    if (lifecycleStatus) drUpdates.lifecycleStatus = lifecycleStatus;
    await db
      .update(deviceRoms)
      .set(drUpdates)
      .where(eq(deviceRoms.id, existing.deviceRomId));
  }

  await db.insert(releaseHistory).values({
    releaseId: existing.id,
    changeType: "admin_override",
    diffSummary: { updates, officialStatus, lifecycleStatus },
    actor: admin.username,
  });

  const posts = await db
    .select()
    .from(sourcePosts)
    .where(eq(sourcePosts.releaseId, existing.id));

  return NextResponse.json({ ok: true, release: updated, sourcePosts: posts.length });
}
