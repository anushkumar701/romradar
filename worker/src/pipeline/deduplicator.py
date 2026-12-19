import hashlib
from urllib.parse import urlparse


def compute_content_hash(raw_text: str) -> str:
    normalized = " ".join(raw_text.split()).strip()
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


def normalize_url_for_dedup(url: str | None) -> str | None:
    if not url:
        return None
    parsed = urlparse(url.strip())
    return f"{parsed.netloc.lower()}{parsed.path.rstrip('/')}"


def is_duplicate_release(candidate: dict, existing_releases: list[dict]) -> int | None:
    """
    Checks whether a newly extracted release matches an existing release record.
    Returns the matching release_id if duplicate, else None.
    """
    cand_url = normalize_url_for_dedup(candidate.get("download_url"))
    cand_date = candidate.get("build_date")
    cand_ver = (candidate.get("rom_version") or "").strip().lower()
    cand_var = candidate.get("variant") or "unknown"

    for rel in existing_releases:
        # 1. Exact normalized download URL match
        ex_url = normalize_url_for_dedup(rel.get("download_url"))
        if cand_url and ex_url and cand_url == ex_url:
            return rel["id"]

        # 2. Same build_date + rom_version + compatible variant
        ex_date = rel.get("build_date")
        ex_ver = (rel.get("rom_version") or "").strip().lower()
        ex_var = rel.get("variant") or "unknown"
        if (
            cand_date
            and ex_date
            and cand_date == ex_date
            and cand_ver
            and ex_ver
            and cand_ver == ex_ver
            and (cand_var == ex_var or "unknown" in (cand_var, ex_var))
        ):
            return rel["id"]

    return None
