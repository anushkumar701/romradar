import re
from urllib.parse import urlparse

from src.collectors.screenshots.gallery_hosts import resolve_gallery_host
from src.collectors.screenshots.gdrive import resolve_gdrive_folder
from src.collectors.screenshots.github_dir import resolve_github_dir
from src.collectors.screenshots.safety import (
    is_allowlisted_screenshot_host,
    validate_image_url,
)
from src.collectors.screenshots.telegra_ph import resolve_telegraph
from src.collectors.screenshots.telegram_post import resolve_telegram_post

_DIRECT_IMG_RE = re.compile(r"\.(?:png|jpe?g|webp)(?:\?.*)?$", re.I)


async def resolve_screenshot_url(url: str) -> list[str]:
    if not url or not is_allowlisted_screenshot_host(url):
        return []
    host = (urlparse(url).hostname or "").lower()
    candidates: list[str] = []

    if host == "telegra.ph" or host.endswith(".telegra.ph"):
        candidates = await resolve_telegraph(url)
    elif host == "t.me":
        candidates = await resolve_telegram_post(url)
    elif host == "github.com" and "/tree/" in url:
        candidates = await resolve_github_dir(url)
    elif "postimg" in host or "ibb.co" in host:
        candidates = await resolve_gallery_host(url, host)
    elif host == "drive.google.com":
        candidates = await resolve_gdrive_folder(url)
    elif _DIRECT_IMG_RE.search(url):
        candidates = [url]

    verified: list[str] = []
    for c in candidates:
        if c in verified:
            continue
        if await validate_image_url(c):
            verified.append(c)
        if len(verified) >= 8:
            break
    return verified


async def resolve_screenshots_from_text(raw_text: str) -> tuple[list[str], str | None]:
    if not raw_text:
        return [], None
    urls = re.findall(r"https://[^\s\)\]>\"']+", raw_text)
    for u in urls:
        low = u.lower()
        if any(
            k in low
            for k in (
                "telegra.ph/",
                "postimg",
                "ibb.co/",
                "github.com/",
                "drive.google.com/drive/folders/",
            )
        ) or _DIRECT_IMG_RE.search(low):
            imgs = await resolve_screenshot_url(u)
            if imgs:
                return imgs, u
    return [], None
