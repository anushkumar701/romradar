import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/db";
import {
  automationLogs,
  brokenLinkReports,
  devices,
  releases,
  userSubmissions,
  workItems,
} from "@/db/schema";
import { desc, eq, inArray, isNotNull, sql } from "drizzle-orm";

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
    [totalDevRow],
    [searchedDevRow],
    queueRows,
    [lastTaskDone],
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
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(devices)
      .where(eq(devices.isActive, true)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(devices)
      .where(isNotNull(devices.lastDiscoveryAt)),
    db
      .select({
        kind: workItems.kind,
        state: workItems.state,
        count: sql<number>`count(*)::int`,
      })
      .from(workItems)
      .where(inArray(workItems.state, ["pending", "running", "deferred"]))
      .groupBy(workItems.kind, workItems.state),
    db
      .select({ updatedAt: workItems.updatedAt })
      .from(workItems)
      .where(eq(workItems.state, "done"))
      .orderBy(desc(workItems.updatedAt))
      .limit(1),
  ]);

  const lastSuccessAt = latestSuccess?.createdAt ?? null;
  const staleWarning =
    !lastSuccessAt ||
    Date.now() - new Date(lastSuccessAt).getTime() > 2 * 60 * 60 * 1000;

  const queueNoTask24h =
    Boolean(lastTaskDone?.updatedAt) &&
    Date.now() - new Date(lastTaskDone.updatedAt).getTime() > 24 * 60 * 60 * 1000;

  const pendingTotal = queueRows
    .filter((r) => r.state === "pending")
    .reduce((acc, r) => acc + r.count, 0);
  const estimatedNights = pendingTotal > 0 ? Math.ceil(pendingTotal / 40) : 0;

  return NextResponse.json({
    liveReleaseCount: liveReleaseRow?.count ?? 0,
    openReportsCount: openReportsRow?.count ?? 0,
    pendingSubmissionsCount: pendingSubsRow?.count ?? 0,
    lastSuccessAt,
    staleWarning,
    totalDevicesCount: totalDevRow?.count ?? 0,
    devicesSearchedCount: searchedDevRow?.count ?? 0,
    estimatedNights,
    queueNoTask24h,
    queueByKindState: queueRows,
  });
}
