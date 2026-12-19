from datetime import datetime, timezone
import logging
import re
import httpx

from src.collectors.base import CollectedPost

logger = logging.getLogger(__name__)

_CRDROID_ANDROID_MAP = {
    "12": "16",
    "11": "15",
    "10": "14",
    "9": "13",
}


def parse_crdroid_ota(data: dict, source: dict) -> list[CollectedPost]:
    entries = data.get("response") if isinstance(data, dict) else None
    if not isinstance(entries, list):
        return []

    url = source.get("url") or ""
    cm = re.search(r"/([a-z0-9_]+)\.json", url, re.I)
    codename = ((source.get("metadata") or {}).get("codename") or (cm.group(1) if cm else "")).lower()

    posts: list[CollectedPost] = []
    for item in entries[:10]:
        if not isinstance(item, dict):
            continue
        download_url = item.get("download") or ""
        filename = item.get("filename") or ""
        if not download_url:
            continue

        rom_version = item.get("version")
        if not rom_version and filename:
            m = re.search(r"crDroidAndroid-\d+\.\d+-\d+-v?(\d+\.\d+)", filename, re.I)
            if m:
                rom_version = m.group(1)

        android_version = None
        if filename:
            am = re.search(r"crDroidAndroid-(\d{2})\.\d+", filename, re.I)
            if am:
                android_version = am.group(1)
        if not android_version and rom_version:
            android_version = _CRDROID_ANDROID_MAP.get(str(rom_version).split(".")[0])

        build_date = None
        if item.get("timestamp"):
            try:
                build_date = datetime.fromtimestamp(float(item["timestamp"]), tz=timezone.utc).strftime("%Y-%m-%d")
            except Exception:
                build_date = None

        raw_text = (
            f"crDroid {rom_version or ''} Official\n"
            f"Device: {item.get('device') or codename}\n"
            f"Filename: {filename}\n"
            f"Build Date: {build_date or 'Unknown'}\n"
            f"Download: {download_url}\n"
            f"SHA256: {item.get('sha256') or 'N/A'}"
        )

        posts.append(
            CollectedPost(
                source_id=source["id"],
                external_post_id=filename or download_url[-64:],
                post_url=item.get("forum") or url,
                raw_text=raw_text,
                extra={
                    "structured_release": {
                        "is_rom_related": True,
                        "announcement_type": "new_release",
                        "rom_name": "crDroid",
                        "device_name": item.get("device"),
                        "codenames": [codename] if codename else [],
                        "android_version": android_version,
                        "rom_version": rom_version,
                        "build_date": build_date,
                        "official_status": "official",
                        "maintainer_name": item.get("maintainer") or None,
                        "variant": "vanilla",
                        "download_url": download_url,
                        "recovery_url": item.get("recovery") or None,
                        "changelog_url": item.get("changelog") or None,
                        "sha256": item.get("sha256") or None,
                        "file_size": item.get("size"),
                        "firmware_req": item.get("firmware") or None,
                        "gapps_req": item.get("gapps") or None,
                        "changelog": None,
                        "changelog_source": "none",
                    }
                },
            )
        )
    return posts


async def collect_crdroid(source: dict) -> list[CollectedPost]:
    url = source.get("url")
    if not url:
        return []
    try:
        async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
            resp = await client.get(url, headers={"User-Agent": "ROMRadar-Collector/1.0"})
            if resp.status_code == 404:
                return []
            resp.raise_for_status()
            return parse_crdroid_ota(resp.json(), source)
    except Exception as e:
        logger.warning("crDroid OTA failed for %s: %s", url, e)
        return []
