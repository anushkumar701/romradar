import hashlib
import logging
import re
from urllib.parse import urljoin
import feedparser
import httpx
from bs4 import BeautifulSoup
from src.collectors.base import CollectedPost

logger = logging.getLogger(__name__)


def extract_codenames_from_url(url: str, known_codenames: list[str] | None = None) -> list[str]:
    """Extract lowercase device codenames from URL path/filename using token boundaries."""
    if not url:
        return []
    low = url.lower()
    if known_codenames:
        found: list[str] = []
        for code in known_codenames:
            c = code.lower().strip()
            if not c:
                continue
            if re.search(rf"(?<![a-z0-9]){re.escape(c)}(?![a-z0-9])", low):
                if c not in found:
                    found.append(c)
        return found
    m_sf = re.search(r"/files/([a-z0-9_]+)/", low)
    if m_sf:
        seg = m_sf.group(1)
        if seg not in ("13", "14", "15", "16", "17", "gapps", "vanilla", "official"):
            return [seg]
    return []


async def collect_rss_or_web(source: dict) -> list[CollectedPost]:
    """
    Collects ROM announcements from:
    1. SourceForge / XDA RSS/Atom feeds
    2. Official ROM HTML websites (e.g. crdroid.net/veux/10, evolution-x.org/devices/veux)
    """
    url = source.get("url")
    if not url:
        return []

    posts: list[CollectedPost] = []
    try:
        async with httpx.AsyncClient(timeout=25.0, follow_redirects=True) as client:
            resp = await client.get(url, headers={"User-Agent": "ROMRadar-Collector/1.0"})
            if resp.status_code == 404:
                return []
            resp.raise_for_status()
            content = resp.text

        feed = feedparser.parse(content)
        if feed.entries:
            for entry in feed.entries[:15]:
                entry_id = entry.get("id") or entry.get("link") or entry.get("title", "")
                summary = BeautifulSoup(entry.get("summary", ""), "html.parser").get_text(" ", strip=True)
                raw_text = (
                    f"Title: {entry.get('title', '')}\n"
                    f"Link: {entry.get('link', '')}\n"
                    f"Published: {entry.get('published', '')}\n\n"
                    f"{summary}"
                )
                link_url = entry.get("link") or url
                posts.append(
                    CollectedPost(
                        source_id=source["id"],
                        external_post_id=str(entry_id)[:200],
                        post_url=link_url,
                        raw_text=raw_text,
                        extra={"url_codenames": extract_codenames_from_url(link_url)},
                    )
                )
            return posts

        # HTML website fallback for official ROM portals
        soup = BeautifulSoup(content, "html.parser")
        for tag in soup(["script", "style", "noscript", "svg"]):
            tag.decompose()

        title = soup.title.get_text(" ", strip=True) if soup.title else source.get("name", "")
        for a in soup.find_all("a", href=True):
            href = a["href"]
            label = a.get_text(" ", strip=True)
            if href.startswith("http") and href not in label:
                a.replace_with(f"{label} ({href})")

        body_text = soup.get_text("\n", strip=True)
        if not body_text:
            return []

        media_urls: list[str] = []
        seen_imgs: set[str] = set()
        for img in soup.find_all("img"):
            src = img.get("src") or ""
            if not src or src.startswith("data:"):
                continue
            full_img = urljoin(url, src)
            low_img = full_img.lower()
            if any(skip in low_img for skip in (".svg", "logo", "icon", "avatar", "favicon")):
                continue
            if full_img not in seen_imgs:
                seen_imgs.add(full_img)
                media_urls.append(full_img)

        raw_text = f"Official Website: {title}\nURL: {url}\n\n{body_text[:5000]}"
        page_hash = hashlib.sha256(url.encode("utf-8")).hexdigest()[:16]
        posts.append(
            CollectedPost(
                source_id=source["id"],
                external_post_id=f"web-{page_hash}",
                post_url=url,
                raw_text=raw_text,
                media_urls=media_urls[:8],
            )
        )
    except Exception as e:
        logger.warning("RSS/Web collection failed for %s: %s", url, e)

    return posts
