from datetime import datetime, timezone
import logging
import re
import httpx

from src.collectors.base import CollectedPost

logger = logging.getLogger(__name__)

_LINEAGE_ANDROID_MAP = {
    "24": "17",
    "23": "16",
    "22": "15",
    "21": "14",
    "20": "13",
    "19": "12",
}


def parse_lineageos_builds(data: list, source: dict) -> list[CollectedPost]:
    if not isinstance(data, list):
        return []

    url = source.get("url") or ""
    cm = re.search(r"/devices/([a-z0-9_]+)/", url, re.I)
    codename = ((source.get("metadata") or {}).get("codename") or (cm.group(1) if cm else "")).lower()

    posts: list[CollectedPost] = []
    for item in data[:10]:
        if not isinstance(item, dict):
            continue
        files = item.get("files") or []
        if not isinstance(files, list) or not files:
            continue
        primary = files[0]
        download_url = primary.get("url") or ""
        filename = primary.get("filename") or ""
        if not download_url:
            continue

        rom_version = item.get("version")
        if not rom_version and filename:
            m = re.search(r"lineage-(\d+\.\d+)-", filename, re.I)
            if m:
                rom_version = m.group(1)

        android_version = None
        if rom_version:
            major = str(rom_version).split(".")[0]
            android_version = _LINEAGE_ANDROID_MAP.get(major)

        build_date = item.get("date")
        if not build_date and item.get("datetime"):
            try:
                build_date = datetime.fromtimestamp(float(item["datetime"]), tz=timezone.utc).strftime("%Y-%m-%d")
            except Exception:
                build_date = None

        recovery_url = None
        for f in files[1:]:
            if isinstance(f, dict) and str(f.get("filename", "")).endswith(".img"):
                recovery_url = f.get("url")
                break

        raw_text = (
            f"LineageOS {rom_version or ''} Official\n"
            f"Filename: {filename}\n"
            f"Build Date: {build_date or 'Unknown'}\n"
            f"Download: {download_url}\n"
            f"SHA256: {primary.get('sha256') or 'N/A'}"
        )

        posts.append(
            CollectedPost(
                source_id=source["id"],
                external_post_id=filename or download_url[-64:],
                post_url=f"https://download.lineageos.org/devices/{codename}/builds" if codename else url,
                raw_text=raw_text,
                extra={
                    "structured_release": {
                        "is_rom_related": True,
                        "announcement_type": "new_release",
                        "rom_name": "LineageOS",
                        "codenames": [codename] if codename else [],
                        "android_version": android_version,
                        "rom_version": rom_version,
                        "build_date": build_date,
                        "official_status": "official",
                        "maintainer_name": None,
                        "variant": "vanilla",
                        "download_url": download_url,
                        "recovery_url": recovery_url,
                        "changelog_url": f"https://download.lineageos.org/devices/{codename}/changes" if codename else None,
                        "sha256": primary.get("sha256"),
                        "file_size": primary.get("size"),
                        "changelog": None,
                        "changelog_source": "none",
                    }
                },
            )
        )
    return posts


async def collect_lineageos(source: dict) -> list[CollectedPost]:
    url = source.get("url")
    if not url:
        return []
    try:
        async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
            resp = await client.get(url, headers={"User-Agent": "ROMRadar-Collector/1.0"})
            if resp.status_code == 404:
                return []
            resp.raise_for_status()
            return parse_lineageos_builds(resp.json(), source)
    except Exception as e:
        logger.warning("LineageOS OTA failed for %s: %s", url, e)
        return []
