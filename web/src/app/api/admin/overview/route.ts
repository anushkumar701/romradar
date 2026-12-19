import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/db";
import {
  brokenLinkReports,
  devices,
  releases,
  sources,
  userSubmissions,
} from "@/db/schema";
import { eq, sql } from "drizzle-orm";

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [
    [pendingQueue],
    [totalReleases],
    [totalDevices],
    [activeSources],
    [openReports],
    [pendingSubs],
  ] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(releases)
      .where(eq(releases.verificationStatus, "pending_review")),
    db.select({ count: sql<number>`count(*)::int` }).from(releases),
    db.select({ count: sql<number>`count(*)::int` }).from(devices),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(sources)
      .where(eq(sources.isActive, true)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(brokenLinkReports)
      .where(eq(brokenLinkReports.status, "open")),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(userSubmissions)
      .where(eq(userSubmissions.status, "pending")),
  ]);

  return NextResponse.json({
    pendingQueue: pendingQueue?.count ?? 0,
    totalReleases: totalReleases?.count ?? 0,
    totalDevices: totalDevices?.count ?? 0,
    activeSources: activeSources?.count ?? 0,
    openReports: openReports?.count ?? 0,
    pendingSubmissions: pendingSubs?.count ?? 0,
  });
}
