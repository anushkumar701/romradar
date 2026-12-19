import re
from typing import Literal
from urllib.parse import urlparse

CodenameStatus = Literal["verified", "source_mapped", "conflict", "unverified"]


def _has_token(text: str, token: str) -> bool:
    if not text or not token:
        return False
    pattern = rf"(?<![a-z0-9]){re.escape(token.lower())}(?![a-z0-9])"
    return bool(re.search(pattern, text.lower()))


def verify_codename(
    target_device: dict | None,
    all_devices: list[dict],
    download_url: str | None,
    raw_text: str,
    source_is_single_device: bool = False,
) -> tuple[CodenameStatus, str]:
    """
    Verifies that the release download URL, filename, and post text match
    the target device codename/aliases using alphanumeric token boundaries.
    Returns (codename_status, codename_note).
    """
    if not target_device:
        return "unverified", "No target device matched"

    target_tokens = {target_device["codename"].lower()}
    for alias in target_device.get("aliases") or []:
        if alias:
            target_tokens.add(str(alias).lower())

    other_tokens: dict[str, str] = {}
    for dev in all_devices:
        if dev["id"] == target_device["id"]:
            continue
        dc = dev["codename"].lower()
        if dc not in target_tokens:
            other_tokens[dc] = dev["codename"]
        for alias in dev.get("aliases") or []:
            al = str(alias).lower()
            if al and al not in target_tokens:
                other_tokens[al] = dev["codename"]

    url_str = (download_url or "").strip()
    filename = urlparse(url_str).path.rsplit("/", 1)[-1] if url_str else ""
    url_surface = f"{url_str} {filename}".strip()

    url_target_hits = sorted(t for t in target_tokens if _has_token(url_surface, t))
    url_conflict_hits = sorted({other_tokens[t] for t in other_tokens if _has_token(url_surface, t)})
    text_target_hits = sorted(t for t in target_tokens if _has_token(raw_text, t))
    text_conflict_hits = sorted({other_tokens[t] for t in other_tokens if _has_token(raw_text, t)})

    if url_conflict_hits:
        return "conflict", f"Download URL/filename matches conflicting device(s): {', '.join(url_conflict_hits)}"

    if url_target_hits:
        return "verified", f"Matched target token(s) in download URL/filename: {', '.join(url_target_hits)}"

    if text_conflict_hits and not text_target_hits:
        return "conflict", f"Post text matches conflicting device(s): {', '.join(text_conflict_hits)}"

    if text_target_hits:
        return "verified", f"Matched target token(s) in post text: {', '.join(text_target_hits)}"

    if source_is_single_device:
        return "source_mapped", f"Inferred from single-device source mapping ({target_device['codename']})"

    return "unverified", f"No proven codename token for {target_device['codename']} in URL, filename, or text"
