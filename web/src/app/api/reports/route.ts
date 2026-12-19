import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { brokenLinkReports } from "@/db/schema";
import { brokenReportSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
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

    return NextResponse.json({ ok: true, report: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
