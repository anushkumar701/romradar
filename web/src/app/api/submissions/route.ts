import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { devices, userSubmissions } from "@/db/schema";
import { userSubmissionSchema } from "@/lib/validators";
import {
  checkRateLimit,
  checkSafeBrowsing,
  getClientIp,
  hashIp,
  verifyTurnstile,
} from "@/lib/security";

const TRUSTED_SUBMISSION_DOMAINS = [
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

const SHORTENER_DOMAINS = [
  "bit.ly",
  "tinyurl.com",
  "adf.ly",
  "ouo.io",
  "shrinkme.io",
  "exe.io",
];

function isHostAllowlisted(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return TRUSTED_SUBMISSION_DOMAINS.some(
    (d) => host === d || host.endsWith(`.${d}`)
  );
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const ipHash = hashIp(ip);
    const rl = await checkRateLimit("submissions", ipHash, 5, 3600);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many submissions. Please try again later." },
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

    const parsed = userSubmissionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid submission", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const safeCheck = await checkSafeBrowsing(parsed.data.url);
    if (!safeCheck.safe) {
      return NextResponse.json(
        { error: safeCheck.reason || "Unsafe URL rejected" },
        { status: 400 }
      );
    }

    const codename = parsed.data.deviceCodename.toLowerCase();
    const parsedUrl = new URL(parsed.data.url);
    if (parsedUrl.protocol !== "https:") {
      return NextResponse.json(
        { error: "Only HTTPS URLs are accepted" },
        { status: 400 }
      );
    }
    const domain = parsedUrl.hostname.toLowerCase();
    const isShortener = SHORTENER_DOMAINS.some(
      (s) => domain === s || domain.endsWith(`.${s}`)
    );
    const isTrustedDomain = isHostAllowlisted(domain);

    const [matchedDevice] = await db
      .select({ id: devices.id, codename: devices.codename })
      .from(devices)
      .where(eq(devices.codename, codename));

    let confidence = 0;
    if (parsedUrl.protocol === "https:" && !isShortener) confidence += 40;
    if (isTrustedDomain) confidence += 30;
    if (matchedDevice) confidence += 30;

    // Unknown hosts always become pending; trusted allowlist + high confidence auto-approves submission only (never auto-inserts into sources)
    const autoApproved = isTrustedDomain && confidence >= 70 && !isShortener;

    const [created] = await db
      .insert(userSubmissions)
      .values({
        submissionType: parsed.data.submissionType,
        deviceCodename: codename,
        romName: parsed.data.romName ?? null,
        url: parsed.data.url,
        notes: parsed.data.notes ?? null,
        status: autoApproved ? "approved" : "pending",
      })
      .returning();

    return NextResponse.json(
      { ok: true, submission: created, autoApproved },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
