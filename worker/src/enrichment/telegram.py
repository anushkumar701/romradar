import hashlib
import logging
import re
from dataclasses import dataclass, field
from urllib.parse import urlparse

import httpx
from bs4 import BeautifulSoup

from src.enrichment.website import EnrichedField, USER_AGENT, is_safe_public_https_url

logger = logging.getLogger(__name__)

_LINK_RE = re.compile(r"https?://[^\s\)\]>\"']+")
_TRUSTED_CANDIDATE_HOSTS = {
    "github.com",
    "gitlab.com",
    "sourceforge.net",
    "t.me",
    "xdaforums.com",
    "forum.xda-developers.com",
    "lineageos.org",
    "crdroid.net",
    "evolution-x.org",
    "pixelos.net",
    "projectinfinity-x.com",
    "derpfest.org",
    "alphadroid.org",
    "grapheneos.org",
    "calyxos.org",
    "paranoidandroid.co",
    "paypal.me",
    "ko-fi.com",
}


def _snip_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", errors="ignore")).hexdigest()[:16]


def is_valid_candidate_link(url: str) -> bool:
    if not is_safe_public_https_url(url, resolve_dns=False):
        return False
    host = (urlparse(url).hostname or "").lower()
    return any(host == d or host.endswith(f".{d}") for d in _TRUSTED_CANDIDATE_HOSTS)


@dataclass
class TelegramEnrichResult:
    url: str
    handle: str
    status: str  # ok | unavailable | dead | error
    fields: list[EnrichedField] = field(default_factory=list)
    candidate_links: list[str] = field(default_factory=list)
    error: str | None = None


def parse_telegram_channel_html(html_text: str, channel_url: str, handle: str) -> TelegramEnrichResult:
    """Parse public https://t.me/s/<handle> HTML without joining or posting."""
    soup = BeautifulSoup(html_text, "html.parser")
    fields: list[EnrichedField] = []
    candidates: list[str] = []
    seen_cands: set[str] = set()

    def add_field(name: str, val: object, snippet: str, conf: int = 80):
        if not val:
            return
        snip = " ".join(str(snippet).split())[:240]
        fields.append(
            EnrichedField(
                field=name,
                value=val,
                source_url=channel_url,
                evidence_hash=_snip_hash(snip),
                snippet=snip,
                confidence=conf,
            )
        )

    title_el = soup.select_one(".tgme_channel_info_header_title, .tgme_page_title")
    if title_el:
        title = title_el.get_text(" ", strip=True)[:120]
        add_field("official_name", title, title, 82)

    desc_el = soup.select_one(".tgme_channel_info_description, .tgme_page_description")
    desc_text = ""
    if desc_el:
        for a in desc_el.find_all("a", href=True):
            href = a["href"]
            if href.startswith("http") and href not in a.get_text(" ", strip=True):
                a.replace_with(f"{a.get_text(' ', strip=True)} ({href})")
        desc_text = desc_el.get_text(" ", strip=True)[:400]
        if len(desc_text) >= 10:
            add_field("description", desc_text, desc_text, 80)

    photo_el = soup.select_one(".tgme_page_photo_image")
    if photo_el and photo_el.get("src"):
        src = photo_el["src"]
        if src.startswith("https://") and not src.lower().endswith(".svg"):
            add_field("logo_url", src, src, 78)

    pinned_el = soup.select_one(".tgme_widget_message_pinned .tgme_widget_message_text")
    pinned_text = ""
    if pinned_el:
        for a in pinned_el.find_all("a", href=True):
            href = a["href"]
            if href.startswith("http") and href not in a.get_text(" ", strip=True):
                a.replace_with(f"{a.get_text(' ', strip=True)} ({href})")
        pinned_text = pinned_el.get_text(" ", strip=True)[:500]
        if pinned_text:
            add_field("pinned_message", pinned_text, pinned_text, 75)

    for text_blob in (desc_text, pinned_text):
        for u in _LINK_RE.findall(text_blob):
            u = u.rstrip(".,);")
            if u not in seen_cands and is_valid_candidate_link(u):
                seen_cands.add(u)
                candidates.append(u)

    if not fields:
        return TelegramEnrichResult(url=channel_url, handle=handle, status="unavailable", candidate_links=candidates)
    return TelegramEnrichResult(url=channel_url, handle=handle, status="ok", fields=fields, candidate_links=candidates)


async def enrich_telegram_public(channel_url: str) -> TelegramEnrichResult:
    """Read public t.me/s/<handle> preview (read-only, never joins)."""
    parsed = urlparse(channel_url)
    handle = parsed.path.strip("/").split("/")[-1].lstrip("@")
    if not handle:
        return TelegramEnrichResult(url=channel_url, handle="", status="error", error="Missing handle")

    preview_url = f"https://t.me/s/{handle}"
    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
            resp = await client.get(preview_url, headers={"User-Agent": USER_AGENT})
            if resp.status_code >= 400:
                return TelegramEnrichResult(url=channel_url, handle=handle, status="dead", error=f"HTTP {resp.status_code}")
            return parse_telegram_channel_html(resp.text, f"https://t.me/{handle}", handle)
    except Exception as e:
        return TelegramEnrichResult(url=channel_url, handle=handle, status="error", error=str(e))
