import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { buildVotes } from "@/db/schema";
import { buildVoteSchema } from "@/lib/validators";
import { checkRateLimit, getClientIp, hashIp } from "@/lib/security";

const VOTER_COOKIE = "romradar_voter_id";

export async function POST(req: NextRequest) {
  try {
    const ipHash = hashIp(getClientIp(req));
    const rl = await checkRateLimit("votes", ipHash, 20, 3600);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many votes. Please try again later." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = buildVoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid vote", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existingCookie = req.cookies.get(VOTER_COOKIE)?.value;
    const voterId = existingCookie || crypto.randomBytes(16).toString("hex");
    const salt =
      process.env.IP_HASH_SALT ||
      process.env.ADMIN_SESSION_SECRET ||
      "romradar-vote-salt";
    const voterHash = crypto
      .createHmac("sha256", salt)
      .update(`${voterId}:${ipHash}`)
      .digest("hex");

    await db
      .insert(buildVotes)
      .values({
        releaseId: parsed.data.releaseId,
        voterHash,
        verdict: parsed.data.verdict,
      })
      .onConflictDoUpdate({
        target: [buildVotes.releaseId, buildVotes.voterHash],
        set: { verdict: parsed.data.verdict },
      });

    const rows = await db
      .select({
        verdict: buildVotes.verdict,
        count: sql<number>`count(*)::int`,
      })
      .from(buildVotes)
      .where(eq(buildVotes.releaseId, parsed.data.releaseId))
      .groupBy(buildVotes.verdict);

    const counts: Record<string, number> = {
      boots: 0,
      daily: 0,
      bugs: 0,
      bootloop: 0,
    };
    let totalVotes = 0;
    for (const r of rows) {
      counts[r.verdict] = r.count;
      totalVotes += r.count;
    }

    const res = NextResponse.json({
      ok: true,
      totalVotes,
      counts: totalVotes >= 3 ? counts : null,
    });
    if (!existingCookie) {
      res.cookies.set(VOTER_COOKIE, voterId, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
      });
    }
    return res;
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
