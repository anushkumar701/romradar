import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { devices, sourceDevices, sources, userSubmissions } from "@/db/schema";
import { userSubmissionSchema } from "@/lib/validators";

const TRUSTED_SUBMISSION_DOMAINS = [
  "t.me",
  "github.com",
  "sourceforge.net",
  "lineageos.org",
  "crdroid.net",
  "evolution-x.org",
  "pixelos.net",
  "xdaforums.com",
  "drive.google.com",
  "pixeldrain.com",
];

const SHORTENER_DOMAINS = ["bit.ly", "tinyurl.com", "adf.ly", "ouo.io", "shrinkme.io", "exe.io"];

function inferSourceType(url: string): "telegram_channel" | "github_repo" | "sourceforge" | "ota_json" | "website" {
  const low = url.toLowerCase();
  if (low.includes("t.me/")) return "telegram_channel";
  if (low.includes("github.com/")) return "github_repo";
  if (low.includes("sourceforge.net/")) return "sourceforge";
  if (low.endsWith(".json")) return "ota_json";
  return "website";
}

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

    const codename = parsed.data.deviceCodename.toLowerCase();
    const parsedUrl = new URL(parsed.data.url);
    const domain = parsedUrl.hostname.toLowerCase();
    const isShortener = SHORTENER_DOMAINS.some((s) => domain.includes(s));
    const isTrustedDomain = TRUSTED_SUBMISSION_DOMAINS.some((d) => domain.includes(d));

    const [matchedDevice] = await db
      .select({ id: devices.id, codename: devices.codename })
      .from(devices)
      .where(eq(devices.codename, codename));

    let confidence = 0;
    if (parsedUrl.protocol === "https:" && !isShortener) confidence += 40;
    if (isTrustedDomain) confidence += 30;
    if (matchedDevice) confidence += 30;

    const autoApproved = confidence >= 70 && !isShortener;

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

    if (autoApproved && parsed.data.submissionType === "source") {
      const srcType = inferSourceType(parsed.data.url);
      const tgMatch = parsed.data.url.match(/t\.me\/([a-zA-Z0-9_]+)/i);
      await db
        .insert(sources)
        .values({
          type: srcType,
          name: parsed.data.romName
            ? `${parsed.data.romName} (${codename})`
            : `User Source (${domain})`,
          url: parsed.data.url,
          externalId: tgMatch ? `@${tgMatch[1]}` : parsed.data.url.slice(0, 180),
          reliabilityScore: isTrustedDomain ? 80 : 70,
          discoveryMethod: "user_submitted",
          isActive: true,
        })
        .onConflictDoNothing({ target: sources.url });

      if (matchedDevice) {
        const [src] = await db.select().from(sources).where(eq(sources.url, parsed.data.url));
        if (src) {
          await db
            .insert(sourceDevices)
            .values({ sourceId: src.id, deviceId: matchedDevice.id })
            .onConflictDoNothing();
        }
      }
    }

    return NextResponse.json({ ok: true, submission: created, autoApproved }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
