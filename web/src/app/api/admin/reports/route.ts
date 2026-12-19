import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/db";
import {
  brokenLinkReports,
  deviceRoms,
  devices,
  releases,
  romProjects,
} from "@/db/schema";
import { desc, eq } from "drizzle-orm";

const patchReportSchema = z.object({
  id: z.coerce.number().int().positive(),
  action: z.enum(["hide_build", "dismiss", "recheck"]),
});

const HEAD_RESTRICTED_HOSTS = [
  "drive.google.com",
  "pixeldrain.com",
  "sourceforge.net",
  "mega.nz",
  "mediafire.com",
];

async function liveCheckUrl(url: string): Promise<{ ok: boolean; note: string }> {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return { ok: false, note: "Invalid URL" };
  }
  try {
    const res = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "ROMRadar-Verifier/1.0" },
    });
    if (res.status < 400 || [401, 403, 405].includes(res.status)) {
      return { ok: true, note: `HTTP ${res.status}` };
    }
    if (HEAD_RESTRICTED_HOSTS.some((h) => host.includes(h))) {
      return { ok: true, note: `Known host (${host}; HTTP ${res.status})` };
    }
    return { ok: false, note: `HTTP ${res.status}` };
  } catch (err) {
    if (HEAD_RESTRICTED_HOSTS.some((h) => host.includes(h))) {
      return { ok: true, note: `Known host (${host}; timeout)` };
    }
    return { ok: false, note: String(err) };
  }
}

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const reports = await db
    .select({
      id: brokenLinkReports.id,
      releaseId: brokenLinkReports.releaseId,
      reason: brokenLinkReports.reason,
      reporterNote: brokenLinkReports.reporterNote,
      status: brokenLinkReports.status,
      createdAt: brokenLinkReports.createdAt,
      romName: romProjects.name,
      romVersion: releases.romVersion,
      deviceCodename: devices.codename,
      downloadUrl: releases.downloadUrl,
      linkStatus: releases.linkStatus,
      linkCheckedAt: releases.linkCheckedAt,
    })
    .from(brokenLinkReports)
    .innerJoin(releases, eq(brokenLinkReports.releaseId, releases.id))
    .innerJoin(deviceRoms, eq(releases.deviceRomId, deviceRoms.id))
    .innerJoin(devices, eq(deviceRoms.deviceId, devices.id))
    .innerJoin(romProjects, eq(deviceRoms.romProjectId, romProjects.id))
    .where(eq(brokenLinkReports.status, "open"))
    .orderBy(desc(brokenLinkReports.createdAt))
    .limit(50);

  return NextResponse.json({ reports });
}

export async function PATCH(req: NextRequest) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const [report] = await db
    .select()
    .from(brokenLinkReports)
    .where(eq(brokenLinkReports.id, parsed.data.id))
    .limit(1);

  if (!report) {
    return NextResponse.json({ error: "Report not found" }, { status: 404 });
  }

  if (parsed.data.action === "dismiss") {
    const [updated] = await db
      .update(brokenLinkReports)
      .set({ status: "dismissed" })
      .where(eq(brokenLinkReports.id, report.id))
      .returning();
    return NextResponse.json({ ok: true, report: updated });
  }

  if (parsed.data.action === "hide_build") {
    await db
      .update(releases)
      .set({
        verificationStatus: "hidden_dead",
        linkStatus: "dead",
        deadStrikes: 2,
        linkCheckedAt: new Date(),
      })
      .where(eq(releases.id, report.releaseId));

    const [updated] = await db
      .update(brokenLinkReports)
      .set({ status: "confirmed_dead" })
      .where(eq(brokenLinkReports.id, report.id))
      .returning();
    return NextResponse.json({ ok: true, report: updated });
  }

  // action === "recheck"
  const [rel] = await db
    .select({ id: releases.id, downloadUrl: releases.downloadUrl })
    .from(releases)
    .where(eq(releases.id, report.releaseId))
    .limit(1);

  if (!rel?.downloadUrl) {
    return NextResponse.json({ ok: false, note: "No download URL on release" });
  }

  const check = await liveCheckUrl(rel.downloadUrl);
  if (!check.ok) {
    await db
      .update(releases)
      .set({
        verificationStatus: "hidden_dead",
        linkStatus: "dead",
        deadStrikes: 2,
        linkCheckedAt: new Date(),
      })
      .where(eq(releases.id, rel.id));

    const [updated] = await db
      .update(brokenLinkReports)
      .set({ status: "confirmed_dead" })
      .where(eq(brokenLinkReports.id, report.id))
      .returning();
    return NextResponse.json({ ok: true, report: updated, linkCheck: check });
  }

  await db
    .update(releases)
    .set({
      linkStatus: "ok",
      deadStrikes: 0,
      linkCheckedAt: new Date(),
    })
    .where(eq(releases.id, rel.id));

  const [updated] = await db
    .update(brokenLinkReports)
    .set({ status: "link_working" })
    .where(eq(brokenLinkReports.id, report.id))
    .returning();

  return NextResponse.json({ ok: true, report: updated, linkCheck: check });
}
