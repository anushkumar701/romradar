import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { userSubmissions } from "@/db/schema";
import { userSubmissionSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = userSubmissionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid submission", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const [created] = await db
      .insert(userSubmissions)
      .values({
        submissionType: parsed.data.submissionType,
        deviceCodename: parsed.data.deviceCodename.toLowerCase(),
        romName: parsed.data.romName ?? null,
        url: parsed.data.url,
        notes: parsed.data.notes ?? null,
      })
      .returning();

    return NextResponse.json({ ok: true, submission: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
