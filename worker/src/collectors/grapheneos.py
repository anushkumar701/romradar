from datetime import datetime, timezone
import logging
import re
import httpx

from src.collectors.base import CollectedPost

logger = logging.getLogger(__name__)


def parse_grapheneos_channel_text(
    text: str, source: dict, expected_codename: str | None = None
) -> list[CollectedPost]:
    """
    Parses GrapheneOS channel metadata from https://releases.grapheneos.org/<codename>-<channel>.
    Expected live format: '<build_number> <unix_timestamp> <codename> <channel>'
    e.g. '2026121600 1797388172 shiba stable'
    """
    line = (text or "").strip().splitlines()[0].strip() if (text or "").strip() else ""
    parts = line.split()
    if len(parts) < 4:
        return []

    build_num, ts_str, codename, channel = parts[0], parts[1], parts[2].lower(), parts[3].lower()
    if expected_codename and codename != expected_codename.lower():
        return []

    build_date = None
    if re.match(r"^202\d(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])", build_num):
        build_date = f"{build_num[0:4]}-{build_num[4:6]}-{build_num[6:8]}"
    elif ts_str.isdigit():
        build_date = datetime.fromtimestamp(int(ts_str), tz=timezone.utc).strftime("%Y-%m-%d")

    release_page = f"https://grapheneos.org/releases#{build_num}"
    install_page = "https://grapheneos.org/install/web"
    raw_text = (
        f"GrapheneOS {build_num} ({channel}) Official\n"
        f"Device: {codename}\n"
        f"Build Date: {build_date or 'Unknown'}\n"
        f"Official Web Installer: {install_page}\n"
        f"Release Notes: {release_page}"
    )

    return [
        CollectedPost(
            source_id=source["id"],
            external_post_id=f"grapheneos-{codename}-{build_num}",
            post_url=release_page,
            raw_text=raw_text,
            extra={
                "structured_release": {
                    "is_rom_related": True,
                    "announcement_type": "new_release",
                    "rom_name": "GrapheneOS",
                    "codenames": [codename],
                    "android_version": "15",
                    "rom_version": build_num,
                    "build_date": build_date,
                    "official_status": "official",
                    "variant": "vanilla",
                    "download_url": install_page,
                    "changelog_url": release_page,
                    "install_notes": "Use the official GrapheneOS Web Installer or CLI flasher with an unlocked Pixel bootloader.",
                    "changelog": f"GrapheneOS {build_num} ({channel}) release for {codename}. See {release_page}",
                }
            },
        )
    ]


async def collect_grapheneos(source: dict) -> list[CollectedPost]:
    url = source.get("url") or ""
    if not url:
        return []
    m = re.search(r"releases\.grapheneos\.org/([a-z0-9_]+)-", url.lower())
    expected_codename = m.group(1) if m else None
    try:
        async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
            resp = await client.get(url, headers={"User-Agent": "ROMRadar-Collector/1.0"})
            if resp.status_code != 200:
                return []
            return parse_grapheneos_channel_text(resp.text, source, expected_codename=expected_codename)
    except Exception as e:
        logger.warning("GrapheneOS collector failed for %s: %s", url, e)
        return []
