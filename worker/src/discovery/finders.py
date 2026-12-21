import asyncio
import logging
import re
import httpx
from telethon.errors import FloodWaitError
from telethon.tl.functions.contacts import SearchRequest

from src.discovery.queries import build_device_search_queries

logger = logging.getLogger(__name__)

_TG_HANDLE_RE = re.compile(r"https?://t\.me/([a-zA-Z0-9_]{5,32})")
_SKIP_HANDLES = {"joinchat", "addstickers", "share", "s", "iv", "proxy"}


async def find_candidates_via_telethon_search(
    client,
    devices: list[dict],
    max_devices: int = 5,
    searched_device_ids: set[int] | None = None,
    delay_seconds: float = 3.0,
) -> list[dict]:
    """
    Use Telethon contacts.SearchRequest (public channels only) for rotated devices.
    Stops discovery for the current run immediately on FloodWaitError.
    """
    candidates: list[dict] = []
    seen_handles: set[str] = set()
    first_call = True
    for dev in devices[:max_devices]:
        queries = build_device_search_queries(dev)
        dev_completed = True
        for q in queries[:4]:
            if not first_call and delay_seconds > 0:
                await asyncio.sleep(delay_seconds)
            first_call = False
            try:
                res = await client(SearchRequest(q=q, limit=8))
                for ch in getattr(res, "chats", []) or []:
                    uname = getattr(ch, "username", None)
                    if not uname:
                        continue
                    low = uname.lower()
                    if low in seen_handles or low in _SKIP_HANDLES:
                        continue
                    seen_handles.add(low)
                    candidates.append(
                        {
                            "handle": f"@{uname}",
                            "url": f"https://t.me/{uname}",
                            "device_id": dev["id"],
                            "found_via": f"telethon_search:{q}",
                        }
                    )
            except FloodWaitError as e:
                logger.warning("Discovery stopping for this run due to FloodWaitError (%ss)", e.seconds)
                dev_completed = False
                return candidates
            except Exception as e:
                logger.debug("Telethon search error for %r: %s", q, e)
        if dev_completed and searched_device_ids is not None:
            searched_device_ids.add(dev["id"])
    return candidates


async def find_candidates_from_official_websites(devices: list[dict], max_devices: int = 5) -> list[dict]:
    """Extract support/update t.me links from official ROM device pages & OTA JSONs."""
    candidates: list[dict] = []
    seen: set[str] = set()
    async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
        for dev in devices[:max_devices]:
            code = dev["codename"].lower()
            for page_url in (
                f"https://crdroid.net/{code}/12",
                f"https://crdroid.net/{code}/11",
                f"https://evolution-x.org/devices/{code}",
                f"https://raw.githubusercontent.com/ProjectInfinity-X/official_devices/17/devices/{code}.json",
                f"https://raw.githubusercontent.com/crdroidandroid/android_vendor_crDroidOTA/15.0/{code}.json",
            ):
                try:
                    resp = await client.get(page_url, headers={"User-Agent": "ROMRadar-Discovery/1.0"})
                    if resp.status_code != 200:
                        continue
                    for handle in _TG_HANDLE_RE.findall(resp.text):
                        low = handle.lower()
                        if low in _SKIP_HANDLES or low in seen:
                            continue
                        seen.add(low)
                        candidates.append(
                            {
                                "handle": f"@{handle}",
                                "url": f"https://t.me/{handle}",
                                "device_id": dev["id"],
                                "found_via": f"official_site:{page_url}",
                            }
                        )
                except Exception:
                    continue
    return candidates
