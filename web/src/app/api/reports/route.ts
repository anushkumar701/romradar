import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { brokenLinkReports, releases } from "@/db/schema";
import { brokenReportSchema } from "@/lib/validators";
import {
  checkRateLimit,
  getClientIp,
  hashIp,
  verifyTurnstile,
} from "@/lib/security";

const HEAD_RESTRICTED_HOSTS = [
  "drive.google.com",
  "pixeldrain.com",
  "sourceforge.net",
  "mega.nz",
  "mediafire.com",
];

async function checkReleaseLinkAlive(url: string): Promise<{ ok: boolean; note: string }> {
  let host = "";
  try {
    const parsed = new URL(url);
    host = parsed.hostname.toLowerCase();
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

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rl = await checkRateLimit("reports", hashIp(ip), 5, 3600);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many reports. Please try again later." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const turnstileOk = await verifyTurnstile(body?.turnstileToken, ip);
    if (!turnstileOk) {
      return NextResponse.json(
        { error: "CAPTCHA verification failed" },
        { status: 400 }
      );
    }

    const parsed = brokenReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid report payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const [rel] = await db
      .select({ id: releases.id, downloadUrl: releases.downloadUrl })
      .from(releases)
      .where(eq(releases.id, parsed.data.releaseId))
      .limit(1);

    if (!rel) {
      return NextResponse.json({ error: "Release not found" }, { status: 404 });
    }

    let reportStatus: "open" | "resolved" | "dismissed" | "confirmed_dead" | "link_working" = "open";
    let checkNote: string | null = null;

    if (parsed.data.reason === "broken_download_link" && rel.downloadUrl) {
      const check = await checkReleaseLinkAlive(rel.downloadUrl);
      checkNote = check.note;
      if (!check.ok) {
        reportStatus = "confirmed_dead";
        await db
          .update(releases)
          .set({
            verificationStatus: "hidden_dead",
            linkStatus: "dead",
            deadStrikes: 2,
            linkCheckedAt: new Date(),
          })
          .where(eq(releases.id, rel.id));
      } else {
        reportStatus = "link_working";
        await db
          .update(releases)
          .set({
            linkStatus: "ok",
            deadStrikes: 0,
            linkCheckedAt: new Date(),
          })
          .where(eq(releases.id, rel.id));
      }
    } else {
      await db
        .update(releases)
        .set({ linkCheckedAt: null })
        .where(eq(releases.id, rel.id));
    }

    const [created] = await db
      .insert(brokenLinkReports)
      .values({
        releaseId: parsed.data.releaseId,
        reason: parsed.data.reason,
        reporterNote: parsed.data.reporterNote ?? null,
        status: reportStatus,
      })
      .returning();

    return NextResponse.json(
      { ok: true, report: created, linkCheck: checkNote },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
