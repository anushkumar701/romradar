import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/db";
import { brokenLinkReports } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

const patchReportSchema = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum(["open", "resolved", "dismissed"]),
});

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const reports = await db
    .select()
    .from(brokenLinkReports)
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

  const [updated] = await db
    .update(brokenLinkReports)
    .set({ status: parsed.data.status })
    .where(eq(brokenLinkReports.id, parsed.data.id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Report not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, report: updated });
}
