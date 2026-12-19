import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/db";
import { userSubmissions } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

const patchSubmissionSchema = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum(["approved", "rejected"]),
});

const ALLOWLIST = [
  "t.me",
  "github.com",
  "gitlab.com",
  "sourceforge.net",
  "lineageos.org",
  "crdroid.net",
  "evolution-x.org",
  "pixelos.net",
  "xdaforums.com",
  "drive.google.com",
  "pixeldrain.com",
  "mediafire.com",
  "androidfilehost.com",
  "telegra.ph",
];

function classifyHost(url: string): { host: string; safetyResult: string } {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const trusted =
      parsed.protocol === "https:" &&
      ALLOWLIST.some((d) => host === d || host.endsWith(`.${d}`));
    return {
      host,
      safetyResult: trusted ? "Allowlisted HTTPS" : "Unverified host",
    };
  } catch {
    return { host: "invalid", safetyResult: "Invalid URL" };
  }
}

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await db
    .select()
    .from(userSubmissions)
    .where(eq(userSubmissions.status, "pending"))
    .orderBy(desc(userSubmissions.createdAt))
    .limit(50);

  const submissions = rows.map((s) => ({
    ...s,
    ...classifyHost(s.url),
  }));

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
