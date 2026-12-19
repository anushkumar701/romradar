import logging
from urllib.parse import urlparse
import httpx

from src.ai.extractor import ExtractedRelease

logger = logging.getLogger(__name__)

SUSPICIOUS_SHORTENERS = {
    "bit.ly",
    "tinyurl.com",
    "adf.ly",
    "ouo.io",
    "shrinkme.io",
    "exe.io",
}

TRUSTED_OFFICIAL_DOMAINS = {
    "download.lineageos.org",
    "sourceforge.net",
    "github.com",
    "get.pixelexperience.org",
    "crdroid.net",
    "evolution-x.org",
    "pixelos.net",
}

HEAD_RESTRICTED_ROM_HOSTS = {
    "drive.google.com",
    "pixeldrain.com",
    "sourceforge.net",
    "mega.nz",
    "mediafire.com",
}


async def verify_download_url(url: str | None) -> tuple[bool, str]:
    """
    Checks URL structure, blocks known ad/malware shorteners,
    and performs a lightweight HTTP HEAD check.
    """
    if not url:
        return False, "Missing download URL"

    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return False, "Invalid URL format"

    domain = parsed.netloc.lower()
    if any(short in domain for short in SUSPICIOUS_SHORTENERS):
        return False, f"Suspicious URL shortener detected: {domain}"

    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
            resp = await client.head(url, headers={"User-Agent": "ROMRadar-Verifier/1.0"})
            if resp.status_code < 400:
                return True, f"HTTP {resp.status_code} OK"
            # Some hosts disallow HEAD; try ranged GET
            if resp.status_code in (401, 403, 405):
                get_resp = await client.get(
                    url, headers={"Range": "bytes=0-0", "User-Agent": "ROMRadar-Verifier/1.0"}
                )
                if get_resp.status_code < 400 or get_resp.status_code in (401, 403, 405):
                    return True, f"HTTP {get_resp.status_code} (not dead)"
            if any(host in domain for host in HEAD_RESTRICTED_ROM_HOSTS):
                return True, f"Known ROM host ({domain}; HEAD returned {resp.status_code})"
            return False, f"HTTP {resp.status_code}"
    except Exception as e:
        if any(host in domain for host in HEAD_RESTRICTED_ROM_HOSTS):
            return True, f"Known ROM host ({domain}; HEAD timeout/blocked)"
        return False, f"Link check error: {e}"


def calculate_confidence_and_status(
    extracted: ExtractedRelease,
    matched_device: dict | None,
    source_reliability: int,
    link_ok: bool,
    link_note: str,
    codename_status: str = "verified",
) -> tuple[int, str, list[str]]:
    """
    Scores extracted ROM info (0-100) and decides publishing policy:
    - Auto-publish requires matched_device, link_ok,
      codename_status in ('verified', 'source_mapped'),
      android_version, and (build_date or rom_version).
    - Anything else -> held (hidden; auto-publishes if a 2nd source confirms or ages out at 30d).
    """
    score = 0
    notes: list[str] = []

    if matched_device:
        score += 30
    else:
        notes.append("Device codename not matched to known device")

    if extracted.rom_name:
        score += 15
    else:
        notes.append("Missing ROM name")

    if extracted.android_version:
        score += 10
    if extracted.build_date or extracted.rom_version:
        score += 10

    if link_ok:
        score += 20
    else:
        notes.append(f"Download link unverified: {link_note}")

    if source_reliability >= 80:
        score += 15
    elif source_reliability >= 60:
        score += 8

    # Guard against unverified "official" claims
    if extracted.official_status == "official" and source_reliability < 80:
        domain = urlparse(extracted.download_url or "").netloc.lower()
        if not any(d in domain for d in TRUSTED_OFFICIAL_DOMAINS):
            score -= 15
            notes.append("Official claim from low-reliability source; needs admin review")

    score = max(0, min(100, score))

    if extracted.announcement_type == "discontinued":
        return score, "held", notes + ["Discontinued notice held"]

    if codename_status not in ("verified", "source_mapped"):
        return score, "held", notes + [f"Codename status is {codename_status}"]

    if not extracted.android_version or not (extracted.build_date or extracted.rom_version):
        return score, "held", notes + ["Missing android_version or build_date/rom_version"]

    if matched_device and link_ok:
        return score, "auto_published", notes

    return score, "held", notes
