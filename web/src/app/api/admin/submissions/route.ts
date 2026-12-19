import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/db";
import { devices, sourceDevices, sources, userSubmissions } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

const patchSubmissionSchema = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  action: z.enum(["promote"]).optional(),
});

function inferSourceType(
  url: string
): "telegram_channel" | "github_repo" | "sourceforge" | "ota_json" | "website" {
  const low = url.toLowerCase();
  if (low.includes("t.me/")) return "telegram_channel";
  if (low.includes("github.com/")) return "github_repo";
  if (low.includes("sourceforge.net/")) return "sourceforge";
  if (low.endsWith(".json")) return "ota_json";
  return "website";
}

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const submissions = await db
    .select()
    .from(userSubmissions)
    .orderBy(desc(userSubmissions.createdAt))
    .limit(50);

  return NextResponse.json({ submissions });
}

export async function PATCH(req: NextRequest) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  if (parsed.data.action === "promote") {
    const [sub] = await db
      .select()
      .from(userSubmissions)
      .where(eq(userSubmissions.id, parsed.data.id));
    if (!sub) {
      return NextResponse.json({ error: "Submission not found" }, { status: 404 });
    }

    const srcType = inferSourceType(sub.url);
    const tgMatch = sub.url.match(/t\.me\/([a-zA-Z0-9_]+)/i);
    const domain = new URL(sub.url).hostname.toLowerCase();
    await db
      .insert(sources)
      .values({
        type: srcType,
        name: sub.romName
          ? `${sub.romName} (${sub.deviceCodename})`
          : `User Source (${domain})`,
        url: sub.url,
        externalId: tgMatch ? `@${tgMatch[1]}` : sub.url.slice(0, 180),
        reliabilityScore: 75,
        discoveryMethod: "user_submitted",
        isActive: true,
      })
      .onConflictDoNothing({ target: sources.url });

    const [src] = await db.select().from(sources).where(eq(sources.url, sub.url));
    const [dev] = await db
      .select()
      .from(devices)
      .where(eq(devices.codename, sub.deviceCodename.toLowerCase()));
    if (src && dev) {
      await db
        .insert(sourceDevices)
        .values({ sourceId: src.id, deviceId: dev.id })
        .onConflictDoNothing();
    }

    const [updated] = await db
      .update(userSubmissions)
      .set({ status: "approved" })
      .where(eq(userSubmissions.id, sub.id))
      .returning();

    return NextResponse.json({ ok: true, submission: updated, promotedSource: src });
  }

  if (!parsed.data.status) {
    return NextResponse.json({ error: "Missing status or action" }, { status: 400 });
  }

  const [updated] = await db
    .update(userSubmissions)
    .set({ status: parsed.data.status })
    .where(eq(userSubmissions.id, parsed.data.id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, submission: updated });
}
