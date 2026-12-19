import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { subscriptions } from "@/db/schema";
import { subscriptionSchema } from "@/lib/validators";
import {
  checkRateLimit,
  getClientIp,
  hashIp,
  verifyTurnstile,
} from "@/lib/security";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rl = await checkRateLimit("subscriptions", hashIp(ip), 5, 3600);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many subscription attempts. Please try again later." },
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

    const parsed = subscriptionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid subscription", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (parsed.data.type === "email" && !parsed.data.email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }
    if (parsed.data.type === "web_push" && !parsed.data.pushSubscription) {
      return NextResponse.json(
        { error: "Push subscription object is required" },
        { status: 400 }
      );
    }

    const unsubscribeToken = crypto.randomBytes(24).toString("hex");
    const isWebPush = parsed.data.type === "web_push";
    const confirmToken = isWebPush ? null : crypto.randomBytes(24).toString("hex");
    const [created] = await db
      .insert(subscriptions)
      .values({
        type: parsed.data.type,
        email: parsed.data.email ?? null,
        pushSubscription: parsed.data.pushSubscription ?? null,
        deviceId: parsed.data.deviceId ?? null,
        romProjectId: parsed.data.romProjectId ?? null,
        notifyNewRelease: parsed.data.notifyNewRelease,
        notifyUpdates: parsed.data.notifyUpdates,
        unsubscribeToken,
        confirmToken,
        confirmedAt: isWebPush ? new Date() : null,
        isActive: true,
      })
      .returning();

    return NextResponse.json(
      {
        ok: true,
        id: created.id,
        unsubscribeToken,
        confirmRequired: !isWebPush,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
