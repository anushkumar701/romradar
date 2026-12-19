import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { releases } from "@/db/schema";
import { checkRateLimit, getClientIp, hashIp } from "@/lib/security";

const bodySchema = z.object({
  releaseId: z.coerce.number().int().positive(),
  host: z.string().max(120).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ipHash = hashIp(getClientIp(req));
    const rl = await checkRateLimit("screenshot_error", ipHash, 10, 3600);
    if (!rl.allowed) {
      return NextResponse.json({ error: "Rate limited" }, { status: 429 });
    }

    const body = await req.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const [rel] = await db
      .select({
        id: releases.id,
        screenshotFailCount: releases.screenshotFailCount,
      })
      .from(releases)
      .where(eq(releases.id, parsed.data.releaseId))
      .limit(1);

    if (!rel) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const nextCount = (rel.screenshotFailCount ?? 0) + 1;
    await db
      .update(releases)
      .set({
        screenshotFailCount: sql`COALESCE(${releases.screenshotFailCount}, 0) + 1`,
        screenshotsResolvedAt: null,
        ...(nextCount >= 3 ? { screenshots: [] } : {}),
      })
      .where(eq(releases.id, rel.id));

    return NextResponse.json({ ok: true, failCount: nextCount, host: parsed.data.host ?? null });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
