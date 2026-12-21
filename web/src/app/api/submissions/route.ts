import { NextRequest, NextResponse } from "next/server";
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

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasTokenBoundary(haystack: string, token: string): boolean {
  if (!token || token.length < 3) return false;
  const re = new RegExp(`(?<![a-z0-9])${escapeRegex(token)}(?![a-z0-9])`, "i");
  return re.test(haystack);
}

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

    const rawInput = parsed.data.deviceCodename.trim().toLowerCase();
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

    const allDevices = await db
      .select({
        id: devices.id,
        codename: devices.codename,
        name: devices.name,
        aliases: devices.aliases,
      })
      .from(devices);

    const resolvedSubmitted = allDevices.find(
      (d) =>
        d.codename.toLowerCase() === rawInput ||
        d.name.toLowerCase() === rawInput ||
        (Array.isArray(d.aliases) &&
          d.aliases.some((a) => a.toLowerCase() === rawInput))
    );

    const urlHaystack = `${parsedUrl.pathname} ${parsedUrl.search}`.toLowerCase();
    const urlMatchedDevices = allDevices.filter((d) => {
      const tokens = [
        d.codename.toLowerCase(),
        ...(Array.isArray(d.aliases) ? d.aliases.map((a) => a.toLowerCase()) : []),
      ];
      return tokens.some((t) => hasTokenBoundary(urlHaystack, t));
    });

    if (
      resolvedSubmitted &&
      urlMatchedDevices.length === 1 &&
      urlMatchedDevices[0].codename.toLowerCase() !==
        resolvedSubmitted.codename.toLowerCase()
    ) {
      return NextResponse.json(
        {
          error: `Device mismatch: this link appears to be for ${urlMatchedDevices[0].name} (${urlMatchedDevices[0].codename}) rather than ${resolvedSubmitted.codename}. Please check the device codename or link.`,
        },
        { status: 400 }
      );
    }

    const matchedDevice =
      resolvedSubmitted ??
      (urlMatchedDevices.length === 1 ? urlMatchedDevices[0] : undefined);
    const codename = matchedDevice?.codename.toLowerCase() ?? rawInput;
    const urlConfirmsDevice =
      !!matchedDevice &&
      urlMatchedDevices.some(
        (d) => d.codename.toLowerCase() === matchedDevice.codename.toLowerCase()
      );

    let confidence = 0;
    if (parsedUrl.protocol === "https:" && !isShortener) confidence += 40;
    if (isTrustedDomain) confidence += 30;
    if (matchedDevice) confidence += 30;

    // Unknown hosts or ROM links that don't confirm the device in the URL stay pending
    const autoApproved =
      isTrustedDomain &&
      confidence >= 70 &&
      !isShortener &&
      (parsed.data.submissionType !== "rom" || urlConfirmsDevice);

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
