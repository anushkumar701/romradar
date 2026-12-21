import logging
import os
import re
import httpx

logger = logging.getLogger(__name__)


def parse_lineageos_oems(data: list) -> list[tuple[str, str, str]]:
    """Return list of (oem_name, codename, device_name) from LineageOS /api/v2/oems."""
    if not isinstance(data, list):
        return []
    out: list[tuple[str, str, str]] = []
    for oem in data:
        if not isinstance(oem, dict):
            continue
        oem_name = (oem.get("name") or "").strip()
        for dev in oem.get("devices") or []:
            if not isinstance(dev, dict):
                continue
            code = (dev.get("model") or "").strip().lower()
            name = (dev.get("name") or "").strip()
            if code and name and re.fullmatch(r"[a-z0-9_]{2,20}", code):
                out.append((oem_name, code, name))
    return out


async def sync_official_catalog(conn) -> dict[str, int]:
    """
    Sync official supported devices & OTA JSON sources from LineageOS (/api/v2/oems),
    crDroid (15.0 OTA repo), and Evolution X (vic OTA repo). Idempotent.
    """
    stats = {"devices_ensured": 0, "sources_added": 0}
    headers = {"User-Agent": "ROMRadar-CatalogSync/1.0"}
    gh_headers = {**headers, "Accept": "application/vnd.github+json"}
    token = os.environ.get("GITHUB_TOKEN")
    if token:
        gh_headers["Authorization"] = f"Bearer {token}"

    async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
        with conn.cursor() as cur:
            cur.execute("SELECT id, LOWER(codename) AS codename FROM devices WHERE is_active = true")
            dev_by_code = {r["codename"]: r["id"] for r in cur.fetchall()}

        # 1. LineageOS /api/v2/oems -> link LineageOS OTA v2 sources for known devices (never create 0-ROM devices)
        try:
            resp = await client.get("https://download.lineageos.org/api/v2/oems", headers=headers)
            if resp.status_code == 200:
                entries = parse_lineageos_oems(resp.json())
                for _oem_name, code, _dev_name in entries:
                    dev_id = dev_by_code.get(code)
                    if not dev_id:
                        continue
                    stats["devices_ensured"] += 1
                    ota_url = f"https://download.lineageos.org/api/v2/devices/{code}/builds"
                    with conn.cursor() as cur:
                        cur.execute(
                            """
                            INSERT INTO sources (type, name, url, external_id, reliability_score, discovery_method, is_active)
                            VALUES ('ota_json', %s, %s, %s, 99, 'auto_discovered', true)
                            ON CONFLICT (url) DO NOTHING
                            RETURNING id
                            """,
                            (f"LineageOS Official API v2 ({code})", ota_url, f"lineageos-v2-{code}"),
                        )
                        row = cur.fetchone()
                        if row:
                            stats["sources_added"] += 1
                            src_id = row["id"]
                        else:
                            cur.execute("SELECT id FROM sources WHERE url = %s", (ota_url,))
                            src_id = cur.fetchone()["id"]
                        cur.execute(
                            "INSERT INTO source_devices (source_id, device_id) VALUES (%s, %s) ON CONFLICT DO NOTHING",
                            (src_id, dev_id),
                        )
        except Exception as e:
            logger.warning("LineageOS catalog sync failed: %s", e)

        # 2. crDroid 15.0 & Evolution X vic OTA repos -> link OTA JSON sources to known devices

        for label, api_url, raw_prefix, rel_score in (
            (
                "crDroid Official OTA 15",
                "https://api.github.com/repos/crdroidandroid/android_vendor_crDroidOTA/contents?ref=15.0",
                "https://raw.githubusercontent.com/crdroidandroid/android_vendor_crDroidOTA/15.0/",
                98,
            ),
            (
                "Evolution X Official OTA",
                "https://api.github.com/repos/Evolution-X/OTA/contents/builds?ref=vic",
                "https://raw.githubusercontent.com/Evolution-X/OTA/vic/builds/",
                98,
            ),
            (
                "Project Infinity-X Official OTA",
                "https://api.github.com/repos/ProjectInfinity-X/official_devices/contents/gapps",
                "https://raw.githubusercontent.com/ProjectInfinity-X/official_devices/17/gapps/",
                97,
            ),
            (
                "VoltageOS Official OTA",
                "https://api.github.com/repos/VoltageOS/android_vendor_voltageota/contents?ref=17",
                "https://raw.githubusercontent.com/VoltageOS/android_vendor_voltageota/17/",
                97,
            ),
            (
                "Lunaris-AOSP Official OTA",
                "https://api.github.com/repos/Lunaris-AOSP/OTA/contents/builds?ref=16.2",
                "https://raw.githubusercontent.com/Lunaris-AOSP/OTA/16.2/builds/",
                96,
            ),
        ):
            try:
                resp = await client.get(api_url, headers=gh_headers)
                if resp.status_code != 200:
                    continue
                for item in resp.json():
                    if not isinstance(item, dict):
                        continue
                    fname = item.get("name") or ""
                    if not fname.endswith(".json"):
                        continue
                    code = fname[:-5].lower()
                    dev_id = dev_by_code.get(code)
                    if not dev_id:
                        continue
                    raw_url = f"{raw_prefix}{fname}"
                    with conn.cursor() as cur:
                        cur.execute(
                            """
                            INSERT INTO sources (type, name, url, external_id, reliability_score, discovery_method, is_active)
                            VALUES ('ota_json', %s, %s, %s, %s, 'auto_discovered', true)
                            ON CONFLICT (url) DO NOTHING
                            RETURNING id
                            """,
                            (f"{label} ({code})", raw_url, f"{label.lower().replace(' ', '-')}-{code}", rel_score),
                        )
                        row = cur.fetchone()
                        if row:
                            stats["sources_added"] += 1
                            src_id = row["id"]
                        else:
                            cur.execute("SELECT id FROM sources WHERE url = %s", (raw_url,))
                            src_id = cur.fetchone()["id"]
                        cur.execute(
                            "INSERT INTO source_devices (source_id, device_id) VALUES (%s, %s) ON CONFLICT DO NOTHING",
                            (src_id, dev_id),
                        )
            except Exception as e:
                logger.warning("%s catalog sync failed: %s", label, e)

    return stats
