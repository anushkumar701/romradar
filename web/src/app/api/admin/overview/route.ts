import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/db";
import {
  automationLogs,
  brokenLinkReports,
  deviceRoms,
  devices,
  releases,
  romProjects,
  sources,
  userSubmissions,
  workItems,
} from "@/db/schema";
import { and, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [
    [liveReleaseRow],
    [openReportsRow],
    [pendingSubsRow],
    [latestSuccess],
    [totalDevRow],
    [searchedDevRow],
    queueRows,
    [lastTaskDone],
    [todayDevicesCountRow],
    todayDevices,
    [todayReleasesCountRow],
    todayReleases,
    [todaySourcesCountRow],
    todaySources,
    dailyBuildsRows,
    dailyDevicesRows,
    dailySourcesRows,
    dailyRunsRows,
    recentLogs,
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
      .where(inArray(automationLogs.stage, ["heartbeat", "publish", "nightly_done"]))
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
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(devices)
      .where(gte(devices.createdAt, since24h)),
    db
      .select({
        id: devices.id,
        name: devices.name,
        codename: devices.codename,
      })
      .from(devices)
      .where(gte(devices.createdAt, since24h))
      .orderBy(desc(devices.id))
      .limit(20),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(releases)
      .where(
        and(
          gte(releases.createdAt, since24h),
          inArray(releases.verificationStatus, ["auto_published", "verified"])
        )
      ),
    db
      .select({
        id: releases.id,
        romName: romProjects.name,
        romVersion: releases.romVersion,
        androidVersion: releases.androidVersion,
        deviceName: devices.name,
        codename: devices.codename,
      })
      .from(releases)
      .innerJoin(deviceRoms, eq(releases.deviceRomId, deviceRoms.id))
      .innerJoin(devices, eq(deviceRoms.deviceId, devices.id))
      .innerJoin(romProjects, eq(deviceRoms.romProjectId, romProjects.id))
      .where(
        and(
          gte(releases.createdAt, since24h),
          inArray(releases.verificationStatus, ["auto_published", "verified"])
        )
      )
      .orderBy(desc(releases.id))
      .limit(20),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(sources)
      .where(gte(sources.createdAt, since24h)),
    db
      .select({
        id: sources.id,
        name: sources.name,
        type: sources.type,
      })
      .from(sources)
      .where(gte(sources.createdAt, since24h))
      .orderBy(desc(sources.id))
      .limit(10),
    db
      .select({
        day: sql<string>`to_char(date_trunc('day', ${releases.createdAt}), 'YYYY-MM-DD')`,
        count: sql<number>`count(*)::int`,
      })
      .from(releases)
      .where(
        and(
          gte(releases.createdAt, since7d),
          inArray(releases.verificationStatus, ["auto_published", "verified"])
        )
      )
      .groupBy(sql`date_trunc('day', ${releases.createdAt})`),
    db
      .select({
        day: sql<string>`to_char(date_trunc('day', ${devices.createdAt}), 'YYYY-MM-DD')`,
        count: sql<number>`count(*)::int`,
      })
      .from(devices)
      .where(gte(devices.createdAt, since7d))
      .groupBy(sql`date_trunc('day', ${devices.createdAt})`),
    db
      .select({
        day: sql<string>`to_char(date_trunc('day', ${sources.createdAt}), 'YYYY-MM-DD')`,
        count: sql<number>`count(*)::int`,
      })
      .from(sources)
      .where(gte(sources.createdAt, since7d))
      .groupBy(sql`date_trunc('day', ${sources.createdAt})`),
    db
      .select({
        day: sql<string>`to_char(date_trunc('day', ${automationLogs.createdAt}), 'YYYY-MM-DD')`,
        count: sql<number>`count(*)::int`,
      })
      .from(automationLogs)
      .where(
        and(
          gte(automationLogs.createdAt, since7d),
          inArray(automationLogs.stage, ["heartbeat", "nightly_done", "discovery", "publish"])
        )
      )
      .groupBy(sql`date_trunc('day', ${automationLogs.createdAt})`),
    db
      .select({
        id: automationLogs.id,
        stage: automationLogs.stage,
        message: automationLogs.message,
        createdAt: automationLogs.createdAt,
      })
      .from(automationLogs)
      .where(gte(automationLogs.createdAt, since7d))
      .orderBy(desc(automationLogs.createdAt))
      .limit(25),
  ]);

  const dailyMap = new Map<
    string,
    { day: string; builds: number; devices: number; sources: number; runs: number }
  >();
  const ensureDay = (day: string) => {
    if (!dailyMap.has(day)) {
      dailyMap.set(day, { day, builds: 0, devices: 0, sources: 0, runs: 0 });
    }
    return dailyMap.get(day)!;
  };
  for (const r of dailyBuildsRows) ensureDay(r.day).builds = r.count;
  for (const r of dailyDevicesRows) ensureDay(r.day).devices = r.count;
  for (const r of dailySourcesRows) ensureDay(r.day).sources = r.count;
  for (const r of dailyRunsRows) ensureDay(r.day).runs = r.count;
  const dailyActivity = Array.from(dailyMap.values()).sort((a, b) =>
    b.day.localeCompare(a.day)
  );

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
    today: {
      devicesCount: todayDevicesCountRow?.count ?? 0,
      devices: todayDevices,
      releasesCount: todayReleasesCountRow?.count ?? 0,
      releases: todayReleases,
      sourcesCount: todaySourcesCountRow?.count ?? 0,
      sources: todaySources,
    },
    dailyActivity,
    recentLogs,
  });
}
