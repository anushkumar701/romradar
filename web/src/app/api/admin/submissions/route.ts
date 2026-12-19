import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/db";
import { userSubmissions } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

const patchSubmissionSchema = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum(["pending", "approved", "rejected"]),
});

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
