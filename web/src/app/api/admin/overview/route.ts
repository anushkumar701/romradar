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
} from "@/db/schema";
import { desc, eq, inArray, sql } from "drizzle-orm";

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
    [latestLog],
    [latestHeartbeat],
    recentReleases,
    recentSources,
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
    db
      .select({
        stage: automationLogs.stage,
        message: automationLogs.message,
        createdAt: automationLogs.createdAt,
      })
      .from(automationLogs)
      .orderBy(desc(automationLogs.createdAt))
      .limit(1),
    db
      .select({
        createdAt: automationLogs.createdAt,
      })
      .from(automationLogs)
      .where(inArray(automationLogs.stage, ["heartbeat", "publish"]))
      .orderBy(desc(automationLogs.createdAt))
      .limit(1),
    db
      .select({
        id: releases.id,
        romName: romProjects.name,
        romVersion: releases.romVersion,
        deviceName: devices.name,
        deviceCodename: devices.codename,
        verificationStatus: releases.verificationStatus,
        releaseDate: releases.releaseDate,
      })
      .from(releases)
      .innerJoin(deviceRoms, eq(releases.deviceRomId, deviceRoms.id))
      .innerJoin(devices, eq(deviceRoms.deviceId, devices.id))
      .innerJoin(romProjects, eq(deviceRoms.romProjectId, romProjects.id))
      .orderBy(desc(releases.id))
      .limit(8),
    db
      .select({
        id: sources.id,
        name: sources.name,
        type: sources.type,
        isActive: sources.isActive,
        createdAt: sources.createdAt,
      })
      .from(sources)
      .orderBy(desc(sources.id))
      .limit(5),
  ]);

  let pipelineStatus: "in_progress" | "finished" | "unknown" = "unknown";
  let pipelineMessage = latestLog?.message ?? "No runs recorded yet";
  let pipelineUpdatedAt: string | null = latestLog?.createdAt
    ? new Date(latestLog.createdAt).toISOString()
    : null;
  let pipelineUrl: string | null = null;

  if (latestLog) {
    const ageMs = Date.now() - new Date(latestLog.createdAt).getTime();
    if (latestLog.stage === "collect" && ageMs < 35 * 60 * 1000) {
      pipelineStatus = "in_progress";
    } else if (latestLog.stage === "publish") {
      pipelineStatus = "finished";
    }
  }

  try {
    const ghRes = await fetch(
      "https://api.github.com/repos/anushkumar701/romradar/actions/workflows/collect-roms.yml/runs?per_page=1",
      {
        headers: { "User-Agent": "ROMRadar-Admin/1.0" },
        signal: AbortSignal.timeout(3000),
        cache: "no-store",
      }
    );
    if (ghRes.ok) {
      const ghData = await ghRes.json();
      const latestRun = ghData?.workflow_runs?.[0];
      if (latestRun) {
        pipelineUrl = latestRun.html_url ?? null;
        pipelineUpdatedAt = latestRun.updated_at ?? pipelineUpdatedAt;
        if (latestRun.status === "in_progress" || latestRun.status === "queued" || latestRun.status === "pending") {
          pipelineStatus = "in_progress";
          pipelineMessage = `Collector run #${latestRun.run_number} is currently ${latestRun.status.replace("_", " ")}`;
        } else if (latestRun.status === "completed") {
          pipelineStatus = "finished";
          pipelineMessage = `Collector run #${latestRun.run_number} finished (${latestRun.conclusion ?? "done"})`;
        }
      }
    }
  } catch {
    // Fall back to automationLogs status above
  }

  const lastSuccessAt = latestHeartbeat?.createdAt
    ? new Date(latestHeartbeat.createdAt).toISOString()
    : null;
  const heartbeatStale =
    !lastSuccessAt || Date.now() - new Date(lastSuccessAt).getTime() > 2 * 60 * 60 * 1000;

  return NextResponse.json({
    pendingQueue: pendingQueue?.count ?? 0,
    totalReleases: totalReleases?.count ?? 0,
    totalDevices: totalDevices?.count ?? 0,
    activeSources: activeSources?.count ?? 0,
    openReports: openReports?.count ?? 0,
    pendingSubmissions: pendingSubs?.count ?? 0,
    pipelineStatus,
    pipelineMessage,
    pipelineUpdatedAt,
    pipelineUrl,
    heartbeatStale,
    lastSuccessAt,
    recentReleases,
    recentSources,
  });
}
