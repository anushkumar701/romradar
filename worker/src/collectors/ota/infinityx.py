from datetime import datetime, timezone
import logging
import re
import httpx

from src.collectors.base import CollectedPost

logger = logging.getLogger(__name__)


def _infer_android_from_infinity_version(version: str | None) -> str | None:
    if not version:
        return None
    major = str(version).split(".")[0]
    if major in ("4", "3"):
        return "16" if major == "4" else "15"
    if major in ("2", "1"):
        return "15" if major == "2" else "14"
    return None


def parse_infinityx_ota(data: dict, source: dict) -> list[CollectedPost]:
    entries = data.get("response") if isinstance(data, dict) else None
    if not isinstance(entries, list):
        return []

    url = source.get("url") or ""
    cm = re.search(r"/([a-z0-9_]+)\.json", url, re.I)
    codename = ((source.get("metadata") or {}).get("codename") or (cm.group(1) if cm else "")).lower()
    variant = "vanilla" if "/vanilla/" in url.lower() else "gapps"

    posts: list[CollectedPost] = []
    for item in entries[:10]:
        if not isinstance(item, dict):
            continue
        download_url = item.get("download") or ""
        filename = item.get("filename") or ""
        if not download_url:
            continue

        rom_version = item.get("version")
        android_version = _infer_android_from_infinity_version(rom_version)

        build_date = None
        if item.get("timestamp"):
            try:
                ts = float(item["timestamp"])
                # Guard against future/corrupt timestamps
                if 1577836800 <= ts <= 2000000000:
                    build_date = datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%d")
            except Exception:
                build_date = None
        if not build_date and filename:
            dm = re.search(r"-(\d{2})\.(\d{2})\.(\d{4})-", filename)
            if dm:
                build_date = f"{dm.group(3)}-{dm.group(2)}-{dm.group(1)}"

        raw_text = (
            f"Project Infinity-X {rom_version or ''} Official ({variant.upper()})\n"
            f"Device: {codename}\n"
            f"Filename: {filename}\n"
            f"Build Date: {build_date or 'Unknown'}\n"
            f"Download: {download_url}"
        )

        posts.append(
            CollectedPost(
                source_id=source["id"],
                external_post_id=filename or download_url[-64:],
                post_url=url,
                raw_text=raw_text,
                extra={
                    "structured_release": {
                        "is_rom_related": True,
                        "announcement_type": "new_release",
                        "rom_name": "Project Infinity-X",
                        "device_name": None,
                        "codenames": [codename] if codename else [],
                        "android_version": android_version,
                        "rom_version": str(rom_version) if rom_version else None,
                        "build_date": build_date,
                        "variant": variant,
                        "official_status": "official",
                        "download_url": download_url,
                        "sha256": item.get("md5"),
                        "changelog": None,
                        "changelog_source": "none",
                        "confidence_hints": ["official_ota", "infinityx_official_devices"],
                    }
                },
            )
        )
    return posts


async def collect_infinityx(source: dict) -> list[CollectedPost]:
    url = source.get("url")
    if not url:
        return []
    try:
        async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
            resp = await client.get(url, headers={"User-Agent": "ROMRadar-Collector/1.0"})
            if resp.status_code != 200:
                logger.warning("Infinity-X OTA returned %d for %s", resp.status_code, url)
                return []
            return parse_infinityx_ota(resp.json(), source)
    except Exception as e:
        logger.warning("Infinity-X OTA fetch error for %s: %s", url, e)
        return []
