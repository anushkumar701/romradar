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

    const [created] = await db
      .insert(brokenLinkReports)
      .values({
        releaseId: parsed.data.releaseId,
        reason: parsed.data.reason,
        reporterNote: parsed.data.reporterNote ?? null,
      })
      .returning();

    // Prioritize this release for link re-verification on the next worker run
    await db
      .update(releases)
      .set({ linkCheckedAt: null })
      .where(eq(releases.id, parsed.data.releaseId));

    return NextResponse.json({ ok: true, report: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
