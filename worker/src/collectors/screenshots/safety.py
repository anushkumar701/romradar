import logging
from urllib.parse import urlparse
import httpx

logger = logging.getLogger(__name__)

ALLOWED_SCREENSHOT_HOSTS = {
    "telegra.ph",
    "t.me",
    "telesco.pe",
    "cdn-telegram.org",
    "github.com",
    "raw.githubusercontent.com",
    "user-images.githubusercontent.com",
    "camo.githubusercontent.com",
    "postimg.cc",
    "i.postimg.cc",
    "ibb.co",
    "i.ibb.co",
    "drive.google.com",
    "lh3.googleusercontent.com",
    "lineageos.org",
    "crdroid.net",
    "evolution-x.org",
    "pixelos.net",
    "grapheneos.org",
    "calyxos.org",
    "pixelexperience.org",
    "yaaprom.org",
    "axionos.org",
    "voltageos.org",
}

MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB


def is_allowlisted_screenshot_host(url: str) -> bool:
    try:
        parsed = urlparse(url)
    except Exception:
        return False
    if parsed.scheme != "https" or not parsed.hostname:
        return False
    host = parsed.hostname.lower()
    return any(host == d or host.endswith(f".{d}") for d in ALLOWED_SCREENSHOT_HOSTS)


async def safe_fetch_text(url: str, headers: dict | None = None, timeout: float = 12.0) -> str | None:
    if not is_allowlisted_screenshot_host(url):
        return None
    try:
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True, max_redirects=3) as client:
            resp = await client.get(
                url,
                headers={"User-Agent": "ROMRadar-ScreenshotResolver/1.0", **(headers or {})},
            )
            if not is_allowlisted_screenshot_host(str(resp.url)):
                logger.warning("Blocked redirect to non-allowlisted host: %s", resp.url)
                return None
            if resp.status_code != 200:
                return None
            return resp.text
    except Exception as e:
        logger.debug("safe_fetch_text failed for %s: %s", url, e)
        return None


async def validate_image_url(url: str) -> bool:
    if not is_allowlisted_screenshot_host(url):
        return False
    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=True, max_redirects=3) as client:
            resp = await client.head(url, headers={"User-Agent": "ROMRadar-ScreenshotResolver/1.0"})
            if resp.status_code in (403, 405):
                resp = await client.get(
                    url,
                    headers={"Range": "bytes=0-1024", "User-Agent": "ROMRadar-ScreenshotResolver/1.0"},
                )
            if not is_allowlisted_screenshot_host(str(resp.url)):
                return False
            if resp.status_code >= 400:
                return False
            ctype = (resp.headers.get("content-type") or "").lower()
            if not ctype.startswith("image/") or "svg" in ctype:
                return False
            clen = resp.headers.get("content-length")
            if clen and clen.isdigit() and int(clen) > MAX_IMAGE_BYTES:
                return False
            return True
    except Exception:
        return False
