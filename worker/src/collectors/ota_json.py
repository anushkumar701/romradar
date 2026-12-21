import json
import logging
import re
from datetime import datetime, timezone
import httpx

from src.collectors.base import CollectedPost

logger = logging.getLogger(__name__)


def _ts_to_date(ts: int | float | None) -> str | None:
    if not ts:
        return None
    try:
        return datetime.fromtimestamp(float(ts), tz=timezone.utc).strftime("%Y-%m-%d")
    except Exception:
        return None


async def collect_ota_json(source: dict) -> list[CollectedPost]:
    """
    Collects structured ROM releases from official OTA JSON endpoints
    (crDroid, Evolution X, LineageOS API v2, etc.).
    """
    url = source.get("url")
    if not url:
        return []

    posts: list[CollectedPost] = []
    try:
        async with httpx.AsyncClient(timeout=35.0, follow_redirects=True) as client:
            resp = await client.get(url, headers={"User-Agent": "ROMRadar-Collector/1.0"})
            if resp.status_code == 404:
                return []
            resp.raise_for_status()
            data = resp.json()

        # Format 1: crDroid / Evolution X {"response": [{...}]}
        entries = data.get("response") if isinstance(data, dict) else data
        if not isinstance(entries, list):
            return []

        for item in entries[:10]:
            if not isinstance(item, dict):
                continue
            filename = item.get("filename") or item.get("name") or ""
            download_url = item.get("download") or item.get("url") or ""
            if not download_url and isinstance(item.get("files"), list) and item["files"]:
                download_url = item["files"][0].get("url", "")
                filename = filename or item["files"][0].get("filename", "")
                sha256 = item["files"][0].get("sha256")
            else:
                sha256 = item.get("sha256")

            if not download_url:
                continue

            build_date = _ts_to_date(item.get("timestamp") or item.get("datetime"))
            rom_version = item.get("version")
            if not rom_version and filename:
                m = re.search(r"v?(\d+\.\d+(?:\.\d+)?)", filename)
                if m:
                    rom_version = m.group(1)

            android_ver = None
            if filename:
                am = re.search(r"Android[-_ ]?(\d{2})|[-_](1[2-6])\.0[-_]", filename, re.I)
                if am:
                    android_ver = am.group(1) or am.group(2)

            # Infer ROM name from source name or filename
            src_name = source.get("name", "")
            rom_name = "Unknown ROM"
            for candidate in (
                "LineageOS",
                "crDroid",
                "Evolution X",
                "PixelOS",
                "Project Elixir",
                "Project Infinity-X",
                "VoltageOS",
                "Lunaris-AOSP",
                "SuperiorOS",
                "AlphaDroid",
                "DerpFest",
                "RisingOS",
                "AxionOS",
                "Matrixx",
            ):
                if candidate.lower().replace(" ", "").replace("-", "") in (src_name + filename).lower().replace(" ", "").replace("-", ""):
                    rom_name = candidate
                    break

            codename = (source.get("metadata") or {}).get("codename")
            if not codename:
                cm = re.search(r"/devices/([a-z0-9_]+)/|/([a-z0-9_]+)\.json", url, re.I)
                codename = (cm.group(1) or cm.group(2)).lower() if cm else None
            structured = {
                "is_rom_related": True,
                "announcement_type": "new_release",
                "rom_name": rom_name,
                "device_name": item.get("device"),
                "codenames": [codename] if codename else [],
                "android_version": android_ver or item.get("android"),
                "rom_version": rom_version,
                "build_date": build_date,
                "official_status": "official",
                "maintainer_name": item.get("maintainer") or None,
                "variant": "gapps" if "evolution" in rom_name.lower() or "pixel" in rom_name.lower() else "vanilla",
                "download_url": download_url,
                "recovery_url": item.get("recovery") or None,
                "changelog_url": item.get("changelog") or None,
                "sha256": sha256,
                "firmware_req": item.get("firmware") or None,
                "gapps_req": item.get("gapps") or None,
                "install_notes": None,
                "changelog": f"Official OTA build: {filename}",
                "known_bugs": None,
                "kernel_info": None,
                "selinux_status": None,
                "categories": [],
            }

            raw_text = (
                f"Official OTA JSON Release: {rom_name} {rom_version or ''}\n"
                f"Filename: {filename}\n"
                f"Build Date: {build_date or 'Unknown'}\n"
                f"Download: {download_url}\n"
                f"SHA256: {sha256 or 'N/A'}"
            )
            posts.append(
                CollectedPost(
                    source_id=source["id"],
                    external_post_id=filename or download_url[-64:],
                    post_url=url,
                    raw_text=raw_text,
                    extra={"structured_release": structured},
                )
            )
    except Exception as e:
        logger.warning("OTA JSON collection failed for %s: %s", url, e)

    return posts
