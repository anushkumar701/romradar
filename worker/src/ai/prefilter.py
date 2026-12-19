import re

ROM_KEYWORDS = re.compile(
    r"\b(rom|build|release|lineage|crdroid|evolution|pixelos|hyperos|miui|"
    r"aosp|android\s*1[2-6]|gapps|vanilla|official|unofficial|changelog|"
    r"firmware|recovery|twrp|orangefox|veux|peux|discontinued|sha256)\b",
    re.IGNORECASE,
)

URL_PATTERN = re.compile(r"https?://\S+", re.IGNORECASE)


def should_process_post(raw_text: str) -> bool:
    """
    Lightweight heuristic filter to avoid spending AI free-tier quota
    on short chat replies or unrelated messages.
    """
    if not raw_text or len(raw_text.strip()) < 35:
        return False

    keyword_matches = len(ROM_KEYWORDS.findall(raw_text))
    has_url = bool(URL_PATTERN.search(raw_text))

    # Must have at least 2 ROM-related keywords, or 1 keyword + a URL
    return keyword_matches >= 2 or (keyword_matches >= 1 and has_url)
