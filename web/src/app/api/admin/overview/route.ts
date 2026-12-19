import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/db";
import {
  automationLogs,
  brokenLinkReports,
  releases,
  userSubmissions,
} from "@/db/schema";
import { desc, eq, inArray, sql } from "drizzle-orm";

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [
    [liveReleaseRow],
    [openReportsRow],
    [pendingSubsRow],
    [latestSuccess],
  ] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(releases)
      .where(inArray(releases.verificationStatus, ["auto_published", "verified"])),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(brokenLinkReports)
      .where(eq(brokenLinkReports.status, "open")),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(userSubmissions)
      .where(eq(userSubmissions.status, "pending")),
    db
      .select({
        createdAt: automationLogs.createdAt,
        message: automationLogs.message,
      })
      .from(automationLogs)
      .where(inArray(automationLogs.stage, ["heartbeat", "publish"]))
      .orderBy(desc(automationLogs.createdAt))
      .limit(1),
  ]);

  const lastSuccessAt = latestSuccess?.createdAt ?? null;
  const staleWarning =
    !lastSuccessAt ||
    Date.now() - new Date(lastSuccessAt).getTime() > 2 * 60 * 60 * 1000;

  return NextResponse.json({
    liveReleaseCount: liveReleaseRow?.count ?? 0,
    openReportsCount: openReportsRow?.count ?? 0,
    pendingSubmissionsCount: pendingSubsRow?.count ?? 0,
    lastSuccessAt,
    staleWarning,
  });
}
