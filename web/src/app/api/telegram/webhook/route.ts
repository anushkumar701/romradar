import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { sourcePosts, sources } from "@/db/schema";
import { eq } from "drizzle-orm";

/**
 * Optional Telegram Bot API webhook for maintainer-opted-in channels
 * where our bot is added as an administrator.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const headerSecret = req.headers.get("x-telegram-bot-api-secret-token");

  if (!secret || headerSecret !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const update = await req.json();
    const post = update.channel_post || update.edited_channel_post;
    if (!post || !post.chat) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const username = post.chat.username ? `@${post.chat.username}` : String(post.chat.id);
    const text = post.text || post.caption || "";
    if (!text.trim()) {
      return NextResponse.json({ ok: true, empty: true });
    }

    const [src] = await db
      .select()
      .from(sources)
      .where(eq(sources.externalId, username));

    if (!src) {
      return NextResponse.json({ ok: true, unknownSource: username });
    }

    const contentHash = crypto.createHash("sha256").update(text).digest("hex");
    const postUrl = post.chat.username
      ? `https://t.me/${post.chat.username}/${post.message_id}`
      : src.url;

    await db
      .insert(sourcePosts)
      .values({
        sourceId: src.id,
        externalPostId: String(post.message_id),
        postUrl,
        rawText: text,
        contentHash,
        announcementType: "pending_ai",
        lastEditedAt: update.edited_channel_post ? new Date() : null,
      })
      .onConflictDoUpdate({
        target: [sourcePosts.sourceId, sourcePosts.externalPostId],
        set: {
          rawText: text,
          contentHash,
          lastEditedAt: new Date(),
        },
      });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
