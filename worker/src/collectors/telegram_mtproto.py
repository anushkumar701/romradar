import asyncio
import logging
import re
from datetime import timezone
import httpx
from bs4 import BeautifulSoup
from telethon import TelegramClient
from telethon.errors import FloodWaitError, ChannelPrivateError, UsernameInvalidError
from telethon.sessions import StringSession
from telethon.tl.types import MessageEntityTextUrl

from src.collectors.base import CollectedPost
from src.config import settings

logger = logging.getLogger(__name__)


async def collect_telegram_public_preview(source: dict) -> list[CollectedPost]:
    """
    Fallback for public Telegram channels using Telegram's official public web preview
    (https://t.me/s/<username>) when MTProto credentials are not yet configured.
    Never accesses private channels.
    """
    ext_id = (source.get("external_id") or "").lstrip("@").strip()
    if not ext_id:
        m = re.search(r"t\.me/([a-zA-Z0-9_]+)", source.get("url", ""))
        ext_id = m.group(1) if m else ""
    if not ext_id:
        return []

    last_msg_id = int(source["last_message_id"]) if source.get("last_message_id") else 0
    preview_url = f"https://t.me/s/{ext_id}"
    posts: list[CollectedPost] = []
    max_seen_id = last_msg_id
    try:
        async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
            resp = await client.get(preview_url, headers={"User-Agent": "ROMRadar-Collector/1.0"})
            if resp.status_code != 200:
                return []
            soup = BeautifulSoup(resp.text, "html.parser")

        for msg_wrap in soup.select(".tgme_widget_message"):
            data_post = msg_wrap.get("data-post") or ""
            msg_id = data_post.split("/")[-1] if "/" in data_post else ""
            if msg_id.isdigit():
                mid_int = int(msg_id)
                if mid_int > max_seen_id:
                    max_seen_id = mid_int
                if last_msg_id > 0 and mid_int <= last_msg_id:
                    continue
            text_el = msg_wrap.select_one(".tgme_widget_message_text")
            if not msg_id or not text_el:
                continue

            # Preserve hyperlinks inside Telegram message text
            for a in text_el.find_all("a", href=True):
                href = a["href"]
                label = a.get_text(" ", strip=True)
                if href.startswith("http") and href not in label:
                    a.replace_with(f"{label} ({href})")

            raw_text = text_el.get_text("\n", strip=True)
            if not raw_text.strip():
                continue

            media_urls: list[str] = []
            for photo_el in msg_wrap.select(".tgme_widget_message_photo_wrap"):
                style = photo_el.get("style") or ""
                m_img = re.search(r"url\(['\"]?(https?://[^'\")]+)['\"]?\)", style)
                if m_img:
                    media_urls.append(m_img.group(1))

            posts.append(
                CollectedPost(
                    source_id=source["id"],
                    external_post_id=msg_id,
                    post_url=f"https://t.me/{ext_id}/{msg_id}",
                    raw_text=raw_text,
                    media_urls=media_urls,
                )
            )
    except Exception as e:
        logger.warning("Public Telegram preview failed for %s: %s", ext_id, e)

    if max_seen_id > last_msg_id:
        source["_max_seen_id"] = str(max_seen_id)
    if last_msg_id > 0:
        return posts
    return posts[-settings.telegram_max_messages_per_source:]


async def fetch_linked_screenshots(raw_text: str) -> list[str]:
    """
    Follows 'Screenshots (https://t.me/<channel>/<msg_id>)' links in ROM posts
    and extracts attached screenshot image URLs from Telegram's public embed/preview.
    """
    matches = re.findall(
        r"Screenshots[^\n]*?\((https?://t\.me/([a-zA-Z0-9_]+)/(\d+))\)",
        raw_text,
        re.I,
    )
    if not matches:
        return []

    urls: list[str] = []
    seen: set[str] = set()
    async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
        for _, channel, msg_id in matches[:2]:
            try:
                resp = await client.get(
                    f"https://t.me/s/{channel}/{msg_id}",
                    headers={"User-Agent": "ROMRadar-Collector/1.0"},
                )
                if resp.status_code == 200:
                    soup = BeautifulSoup(resp.text, "html.parser")
                    target_msg = soup.select_one(f".tgme_widget_message[data-post='{channel}/{msg_id}']")
                    if target_msg:
                        # If part of a Telegram grouped album, collect all photos in the album
                        for el in target_msg.select(".tgme_widget_message_photo_wrap"):
                            style = el.get("style") or ""
                            m_img = re.search(r"url\(['\"]?(https?://[^'\")]+)['\"]?\)", style)
                            if m_img and m_img.group(1) not in seen:
                                seen.add(m_img.group(1))
                                urls.append(m_img.group(1))
                    # Also check consecutive album message IDs (msg_id+1 .. msg_id+6) if only 1 photo was on msg_id
                    if len(urls) <= 1 and msg_id.isdigit():
                        base_id = int(msg_id)
                        for offset in range(1, 7):
                            adj = soup.select_one(f".tgme_widget_message[data-post='{channel}/{base_id + offset}']")
                            if not adj or adj.select_one(".tgme_widget_message_text"):
                                break
                            for el in adj.select(".tgme_widget_message_photo_wrap"):
                                style = el.get("style") or ""
                                m_img = re.search(r"url\(['\"]?(https?://[^'\")]+)['\"]?\)", style)
                                if m_img and m_img.group(1) not in seen:
                                    seen.add(m_img.group(1))
                                    urls.append(m_img.group(1))
                if len(urls) <= 1:
                    emb = await client.get(
                        f"https://t.me/{channel}/{msg_id}?embed=1",
                        headers={"User-Agent": "ROMRadar-Collector/1.0"},
                    )
                    if emb.status_code == 200:
                        esoup = BeautifulSoup(emb.text, "html.parser")
                        for el in esoup.select(".tgme_widget_message_photo_wrap"):
                            style = el.get("style") or ""
                            m_img = re.search(r"url\(['\"]?(https?://[^'\")]+)['\"]?\)", style)
                            if m_img and m_img.group(1) not in seen:
                                seen.add(m_img.group(1))
                                urls.append(m_img.group(1))
            except Exception:
                continue
    return urls[:8]


def _expand_telethon_entities(text: str, entities) -> str:
    """Expand MessageEntityTextUrl hyperlinks into 'label (url)' so masked links are preserved."""
    if not text or not entities:
        return text
    url_entities = [e for e in entities if isinstance(e, MessageEntityTextUrl) and getattr(e, "url", None)]
    if not url_entities:
        return text
    utf16 = text.encode("utf-16-le")
    # Apply from end to start so earlier offsets remain valid
    for ent in sorted(url_entities, key=lambda e: e.offset, reverse=True):
        start_b = ent.offset * 2
        end_b = (ent.offset + ent.length) * 2
        if end_b > len(utf16) or start_b < 0:
            continue
        label = utf16[start_b:end_b].decode("utf-16-le", errors="ignore")
        if ent.url and ent.url not in label:
            replacement = f"{label} ({ent.url})".encode("utf-16-le")
            utf16 = utf16[:start_b] + replacement + utf16[end_b:]
    return utf16.decode("utf-16-le", errors="ignore")


def collect_album_post_urls(messages: list, username: str | None) -> dict[int, list[str]]:
    """Group Telegram messages sharing a grouped_id into ordered post URLs for album photo resolution."""
    if not username:
        return {}
    by_group: dict[int, list[str]] = {}
    for m in messages:
        gid = getattr(m, "grouped_id", None)
        has_photo = bool(getattr(m, "photo", None) or getattr(m, "media", None))
        if gid and has_photo:
            by_group.setdefault(gid, []).append(f"https://t.me/{username}/{m.id}")
    return by_group


async def collect_telegram_source(
    client: TelegramClient,
    source: dict,
    known_post_ids: list[str],
) -> tuple[list[CollectedPost], list[str]]:
    """
    Incrementally polls a Telegram public channel/group or authorized private channel.
    Returns (new_or_edited_posts, deleted_external_post_ids).
    Never bypasses Telegram access controls; handles FloodWaitError respectfully.
    """
    target = source.get("external_id") or source.get("url")
    if not target:
        return [], []

    last_msg_id = int(source["last_message_id"]) if source.get("last_message_id") else 0
    # Backfill up to 100 recent messages ONLY on the first-ever read (when last_message_id is unset)
    needs_backfill = not source.get("last_message_id")
    fetch_min_id = 0 if needs_backfill else last_msg_id
    fetch_limit = max(settings.telegram_max_messages_per_source, 100) if needs_backfill else settings.telegram_max_messages_per_source

    posts: list[CollectedPost] = []
    deleted_ids: list[str] = []

    try:
        entity = await client.get_entity(target)
        username = getattr(entity, "username", None)

        # 1. Fetch new (or backfill) messages and group albums
        raw_msgs = []
        max_seen_id = last_msg_id
        async for msg in client.iter_messages(
            entity,
            min_id=fetch_min_id,
            limit=fetch_limit,
        ):
            raw_msgs.append(msg)
            mid = getattr(msg, "id", None)
            if isinstance(mid, int) and mid > max_seen_id:
                max_seen_id = mid

        if max_seen_id > last_msg_id:
            source["_max_seen_id"] = str(max_seen_id)

        albums_by_gid = collect_album_post_urls(raw_msgs, username)
        for msg in raw_msgs:
            text = _expand_telethon_entities(msg.message or "", getattr(msg, "entities", None))
            if not text.strip():
                continue
            post_url = (
                f"https://t.me/{username}/{msg.id}"
                if username
                else source.get("url", "")
            )
            gid = getattr(msg, "grouped_id", None)
            album_urls = albums_by_gid.get(gid, []) if gid else ([] if not getattr(msg, "photo", None) else [post_url])
            posts.append(
                CollectedPost(
                    source_id=source["id"],
                    external_post_id=str(msg.id),
                    post_url=post_url,
                    raw_text=text,
                    fetched_at=msg.date.astimezone(timezone.utc) if msg.date else None,
                    edited_at=msg.edit_date.astimezone(timezone.utc) if msg.edit_date else None,
                    extra={
                        "has_media": bool(getattr(msg, "media", None)),
                        "grouped_id": gid,
                        "album_post_urls": album_urls[:8],
                    },
                )
            )

        # 2. Check recent known posts for edits or deletions (up to 20 most recent)
        recent_ids = [int(pid) for pid in known_post_ids[:20] if pid.isdigit()]
        if recent_ids:
            await asyncio.sleep(settings.telegram_delay_seconds)
            fetched_map = {}
            msgs = await client.get_messages(entity, ids=recent_ids)
            for pid, m in zip(recent_ids, msgs):
                if m is None:
                    deleted_ids.append(str(pid))
                else:
                    fetched_map[pid] = m
                    text = _expand_telethon_entities(m.message or "", getattr(m, "entities", None))
                    if m.edit_date and text.strip():
                        post_url = (
                            f"https://t.me/{username}/{m.id}"
                            if username
                            else source.get("url", "")
                        )
                        posts.append(
                            CollectedPost(
                                source_id=source["id"],
                                external_post_id=str(m.id),
                                post_url=post_url,
                                raw_text=text,
                                edited_at=m.edit_date.astimezone(timezone.utc),
                            )
                        )

        await asyncio.sleep(settings.telegram_delay_seconds)
    except FloodWaitError as e:
        if e.seconds <= 30:
            logger.warning("Telegram FloodWait for %s: %ss (sleeping)", target, e.seconds)
            await asyncio.sleep(e.seconds + 1)
        else:
            logger.warning(
                "Skipping Telegram channel %s for this run due to FloodWait %ss (>30s)",
                target,
                e.seconds,
            )
            return posts, deleted_ids
    except (ChannelPrivateError, UsernameInvalidError) as e:
        logger.warning("Cannot access Telegram source %s: %s", target, e)
    except Exception as e:
        logger.exception("Telegram collection error for %s: %s", target, e)

    return posts, deleted_ids


async def _collect_public_fallback(sources: list[dict]) -> tuple[dict[int, list[CollectedPost]], dict[int, list[str]]]:
    all_posts: dict[int, list[CollectedPost]] = {}
    for src in sources:
        if src.get("type") == "telegram_channel":
            all_posts[src["id"]] = await collect_telegram_public_preview(src)
    return all_posts, {}


async def run_telegram_batch(sources: list[dict], known_posts_by_source: dict[int, list[str]]):
    if not (settings.telegram_api_id and settings.telegram_api_hash and settings.telegram_session_string):
        logger.info("Telegram MTProto not configured; using public web preview for public channels.")
        return await _collect_public_fallback(sources)

    session_str = settings.telegram_session_string.strip()
    try:
        session = StringSession(session_str)
    except Exception as e:
        logger.warning("Invalid TELEGRAM_SESSION_STRING (%s); falling back to public web preview.", e)
        return await _collect_public_fallback(sources)

    all_posts: dict[int, list[CollectedPost]] = {}
    all_deleted: dict[int, list[str]] = {}

    try:
        async with TelegramClient(
            session,
            settings.telegram_api_id,
            settings.telegram_api_hash.strip(),
        ) as client:
            for src in sources:
                posts, deleted = await collect_telegram_source(
                    client, src, known_posts_by_source.get(src["id"], [])
                )
                all_posts[src["id"]] = posts
                all_deleted[src["id"]] = deleted
    except Exception as e:
        logger.warning("Telegram MTProto batch failed (%s); falling back to public web preview.", e)
        return await _collect_public_fallback(sources)

    return all_posts, all_deleted
