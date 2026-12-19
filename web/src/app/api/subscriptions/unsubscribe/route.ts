import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { subscriptions } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const token = searchParams.get("token");
  if (!token) {
    return NextResponse.json({ error: "Missing token" }, { status: 400 });
  }

  const updated = await db
    .update(subscriptions)
    .set({ isActive: false })
    .where(eq(subscriptions.unsubscribeToken, token))
    .returning();

  if (updated.length === 0) {
    return NextResponse.json({ error: "Invalid token" }, { status: 404 });
  }

  return new NextResponse(
    `<!doctype html><html><body style="background:#0f1419;color:#e6edf3;font-family:sans-serif;padding:40px;text-align:center;">
      <h2>Unsubscribed</h2>
      <p>You have been unsubscribed from ROMRadar notifications.</p>
      <a href="/" style="color:#6ee7b7;">Return to ROMRadar</a>
    </body></html>`,
    { headers: { "Content-Type": "text/html" } }
  );
}
