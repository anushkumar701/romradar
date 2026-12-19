from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import re
import httpx
from bs4 import BeautifulSoup

from src.ai.prefilter import should_process_post
from src.discovery.config import (
    ALLOWLISTED_DOWNLOAD_HOSTS,
    DEFAULT_DISCOVERY_CONFIG,
    DiscoveryConfig,
    SPAM_KEYWORDS,
)


@dataclass
class ValidationResult:
    passed: bool
    score: int
    state: str  # active | rejected | dead
    reason: str
    is_multi_device: bool = False


def _has_token(text: str, token: str) -> bool:
    if not text or not token:
        return False
    return bool(re.search(rf"(?<![a-z0-9]){re.escape(token.lower())}(?![a-z0-9])", text.lower()))


def score_channel_for_device(
    channel_meta: dict,
    posts: list[dict],
    device: dict,
    all_devices: list[dict],
    rom_catalog: list[dict] | None = None,
    config: DiscoveryConfig = DEFAULT_DISCOVERY_CONFIG,
    now: datetime | None = None,
) -> ValidationResult:
    """
    Pure validation and scoring function for a candidate Telegram channel/group
    against a target device.
    """
    now = now or datetime.now(timezone.utc)
    if not posts:
        return ValidationResult(False, 0, "dead", "No readable public posts found")

    title = (channel_meta.get("title") or "").strip()
    username = (channel_meta.get("username") or "").strip()
    description = (channel_meta.get("description") or "").strip()
    header_blob = f"{title} {username} {description}".lower()

    if any(sp in header_blob for sp in SPAM_KEYWORDS):
        return ValidationResult(False, 0, "rejected", "Spam keywords in channel metadata")

    target_codes = [device["codename"].lower()] + [
        str(a).lower() for a in (device.get("aliases") or []) if a and len(str(a)) >= 3
    ]
    device_name_tokens = [t.lower() for t in re.split(r"\s+", device.get("name") or "") if len(t) >= 3]

    other_codes: set[str] = set()
    for d in all_devices:
        if d.get("codename", "").lower() == device["codename"].lower():
            continue
        other_codes.add(d["codename"].lower())

    rom_tokens: list[str] = []
    for rp in rom_catalog or []:
        if rp.get("name"):
            rom_tokens.append(str(rp["name"]).lower())
        for al in rp.get("aliases") or []:
            if len(str(al)) >= 4:
                rom_tokens.append(str(al).lower())

    score = 0
    if any(_has_token(header_blob, tc) for tc in target_codes) or (
        len(device_name_tokens) >= 2 and sum(1 for t in device_name_tokens if t in header_blob) >= 2
    ):
        score += 25

    window = posts[: config.validation_post_window]
    chatty_count = 0
    release_posts_for_target = 0
    allowlisted_links = 0
    non_allowlisted_links = 0
    other_device_hits = 0
    target_hits = 0
    has_recent = False
    rom_name_hits = 0
    spam_posts = 0

    cutoff = now - timedelta(days=config.recency_days)

    for p in window:
        raw = p.get("raw_text") or ""
        low = raw.lower()
        if any(sp in low for sp in SPAM_KEYWORDS):
            spam_posts += 1

        if not should_process_post(raw):
            chatty_count += 1

        dt = p.get("date")
        if isinstance(dt, datetime):
            dt_utc = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
            if dt_utc >= cutoff:
                has_recent = True
        elif isinstance(dt, str):
            try:
                dt_utc = datetime.fromisoformat(dt.replace("Z", "+00:00"))
                if dt_utc.tzinfo is None:
                    dt_utc = dt_utc.replace(tzinfo=timezone.utc)
                if dt_utc >= cutoff:
                    has_recent = True
            except Exception:
                pass

        urls = re.findall(r"https?://[^\s\)\]>\"']+", raw)
        post_has_allowlisted = False
        for u in urls:
            ulow = u.lower()
            if "t.me/" in ulow or "telegra.ph/" in ulow:
                continue
            if any(h in ulow for h in ALLOWLISTED_DOWNLOAD_HOSTS):
                allowlisted_links += 1
                post_has_allowlisted = True
            else:
                non_allowlisted_links += 1

        has_target = any(_has_token(raw, tc) for tc in target_codes)
        if has_target:
            target_hits += 1
            if post_has_allowlisted:
                release_posts_for_target += 1

        for oc in other_codes:
            if _has_token(raw, oc):
                other_device_hits += 1
                break

        if any(rt in low for rt in rom_tokens):
            rom_name_hits += 1

    if spam_posts >= 2:
        return ValidationResult(False, 0, "rejected", "Spam content detected in posts")

    chatty_ratio = chatty_count / max(1, len(window))
    if chatty_ratio > config.max_chatty_ratio and release_posts_for_target < 2:
        return ValidationResult(False, 0, "rejected", f"Mostly chatty group (chatty_ratio={chatty_ratio:.2f})")

    if non_allowlisted_links > allowlisted_links and release_posts_for_target == 0:
        return ValidationResult(False, 0, "rejected", "Mostly non-allowlisted download hosts")

    if target_hits == 0:
        return ValidationResult(False, 0, "rejected", "Target device codename not found in recent posts")

    if other_device_hits > target_hits * 2 and release_posts_for_target < 2:
        return ValidationResult(False, 0, "rejected", "Channel primarily posts for other devices")

    score += min(45, release_posts_for_target * 15)
    if has_recent:
        score += 15
    if rom_name_hits >= 1:
        score += 15

    score = max(0, min(100, score))
    is_multi = other_device_hits >= 2
    if score >= config.min_discovery_score and release_posts_for_target >= 1:
        return ValidationResult(True, score, "active", f"Validated ({release_posts_for_target} matching release posts)", is_multi_device=is_multi)

    return ValidationResult(False, score, "rejected", f"Score {score} below threshold {config.min_discovery_score}")


async def fetch_public_channel_preview(handle: str, limit: int = 30) -> tuple[dict, list[dict]]:
    """Read public channel metadata and last ~30 posts via https://t.me/s/<handle> without joining."""
    clean = handle.lstrip("@").strip()
    if not clean:
        return {}, []
    url = f"https://t.me/s/{clean}"
    try:
        async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
            resp = await client.get(url, headers={"User-Agent": "ROMRadar-Discovery/1.0"})
            if resp.status_code != 200:
                return {}, []
            soup = BeautifulSoup(resp.text, "html.parser")
    except Exception:
        return {}, []

    title_el = soup.select_one(".tgme_channel_info_header_title")
    desc_el = soup.select_one(".tgme_channel_info_description")
    meta = {
        "username": f"@{clean}",
        "title": title_el.get_text(" ", strip=True) if title_el else "",
        "description": desc_el.get_text(" ", strip=True) if desc_el else "",
    }
    posts: list[dict] = []
    for msg_wrap in soup.select(".tgme_widget_message"):
        text_el = msg_wrap.select_one(".tgme_widget_message_text")
        if not text_el:
            continue
        for a in text_el.find_all("a", href=True):
            href = a["href"]
            label = a.get_text(" ", strip=True)
            if href.startswith("http") and href not in label:
                a.replace_with(f"{label} ({href})")
        raw = text_el.get_text("\n", strip=True)
        time_el = msg_wrap.select_one("time[datetime]")
        dt = time_el.get("datetime") if time_el else None
        if raw:
            posts.append({"raw_text": raw, "date": dt})
    return meta, posts[-limit:]
