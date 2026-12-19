import crypto from "crypto";
import { NextRequest } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimits } from "@/db/schema";

export function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

export function hashIp(ip: string): string {
  const salt =
    process.env.IP_HASH_SALT ||
    process.env.ADMIN_SESSION_SECRET ||
    "romradar-default-ip-salt";
  return crypto.createHmac("sha256", salt).update(ip).digest("hex");
}

export async function checkRateLimit(
  bucket: string,
  identifier: string,
  limit: number,
  windowSeconds: number
): Promise<{ allowed: boolean; remaining: number }> {
  const salt =
    process.env.IP_HASH_SALT ||
    process.env.ADMIN_SESSION_SECRET ||
    "romradar-default-ip-salt";
  const keyHash = crypto
    .createHmac("sha256", salt)
    .update(`${bucket}:${identifier}`)
    .digest("hex");

  try {
    const res = await db.execute(sql`
      INSERT INTO rate_limits (key_hash, window_start, count, expires_at)
      VALUES (
        ${keyHash},
        NOW(),
        1,
        NOW() + (${windowSeconds} * INTERVAL '1 second')
      )
      ON CONFLICT (key_hash) DO UPDATE SET
        count = CASE
          WHEN rate_limits.expires_at < NOW() THEN 1
          ELSE rate_limits.count + 1
        END,
        window_start = CASE
          WHEN rate_limits.expires_at < NOW() THEN NOW()
          ELSE rate_limits.window_start
        END,
        expires_at = CASE
          WHEN rate_limits.expires_at < NOW() THEN NOW() + (${windowSeconds} * INTERVAL '1 second')
          ELSE rate_limits.expires_at
        END
      RETURNING count
    `);
    const count = Number((res.rows?.[0] as { count?: number } | undefined)?.count ?? 1);
    return { allowed: count <= limit, remaining: Math.max(0, limit - count) };
  } catch {
    return { allowed: true, remaining: limit };
  }
}

export async function verifyTurnstile(
  token: string | undefined,
  ip: string
): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token) return false;

  try {
    const form = new URLSearchParams({
      secret,
      response: token,
      remoteip: ip,
    });
    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}

export async function checkSafeBrowsing(
  url: string
): Promise<{ safe: boolean; reason?: string }> {
  const apiKey = process.env.GOOGLE_SAFE_BROWSING_KEY;
  if (!apiKey) return { safe: true };

  try {
    const res = await fetch(
      `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client: { clientId: "romradar", clientVersion: "1.0.0" },
          threatInfo: {
            threatTypes: [
              "MALWARE",
              "SOCIAL_ENGINEERING",
              "UNWANTED_SOFTWARE",
              "POTENTIALLY_HARMFUL_APPLICATION",
            ],
            platformTypes: ["ANY_PLATFORM"],
            threatEntryTypes: ["URL"],
            threatEntries: [{ url }],
          },
        }),
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!res.ok) return { safe: true };
    const data = (await res.json()) as { matches?: Array<{ threatType?: string }> };
    if (data.matches && data.matches.length > 0) {
      return {
        safe: false,
        reason: `Flagged by Google Safe Browsing (${data.matches[0].threatType ?? "unsafe"})`,
      };
    }
    return { safe: true };
  } catch {
    return { safe: true };
  }
}
