import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { subscriptions } from "@/db/schema";

export async function GET(req: NextRequest) {
  const token = new URL(req.url).searchParams.get("token");
  if (!token) {
    return NextResponse.json({ error: "Missing confirmation token" }, { status: 400 });
  }

  const [updated] = await db
    .update(subscriptions)
    .set({ confirmedAt: new Date(), isActive: true })
    .where(eq(subscriptions.confirmToken, token))
    .returning({ id: subscriptions.id });

  if (!updated) {
    return NextResponse.json({ error: "Invalid or expired token" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, message: "Subscription confirmed." });
}
