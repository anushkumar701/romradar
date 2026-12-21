import asyncio
import hashlib
import ipaddress
import json
import logging
import re
import socket
import time
from dataclasses import dataclass, field
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import httpx
from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)

USER_AGENT = "ROMRadar-Enricher/1.0 (+https://romradar.vercel.app)"
_HOST_LAST_REQ: dict[str, float] = {}
_ROBOTS_CACHE: dict[str, RobotFileParser | None] = {}

_SOCIAL_PATTERNS = {
    "telegram": re.compile(r"https?://t\.me/[a-zA-Z0-9_]{4,32}", re.I),
    "github": re.compile(r"https?://github\.com/[a-zA-Z0-9_.-]+(?:/[a-zA-Z0-9_.-]+)?", re.I),
    "xda": re.compile(r"https?://(?:xdaforums\.com|forum\.xda-developers\.com)/[^\s\"'<>]+", re.I),
    "donate": re.compile(r"https?://(?:paypal\.me|ko-fi\.com|patreon\.com|buymeacoffee\.com)/[^\s\"'<>]+", re.I),
}


def _registrable_domain(hostname: str) -> str:
    parts = [p for p in hostname.lower().strip(".").split(".") if p]
    if len(parts) <= 2:
        return ".".join(parts)
    return ".".join(parts[-2:])


def is_safe_public_https_url(url: str, resolve_dns: bool = True) -> bool:
    """Allow only https URLs pointing to public, non-private/loopback/link-local hosts."""
    try:
        parsed = urlparse(url)
    except Exception:
        return False
    if parsed.scheme != "https" or not parsed.hostname:
        return False
    host = parsed.hostname.lower()
    if host in ("localhost", "localhost.localdomain") or host.endswith(".local") or host.endswith(".internal"):
        return False
    try:
        ip = ipaddress.ip_address(host)
        return not (ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast)
    except ValueError:
        pass
    if not resolve_dns:
        return True
    try:
        for info in socket.getaddrinfo(host, None):
            addr = info[4][0]
            ip = ipaddress.ip_address(addr)
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                return False
    except Exception:
        return False
    return True


def is_same_registrable_redirect(orig_url: str, final_url: str) -> bool:
    h1 = (urlparse(orig_url).hostname or "").lower()
    h2 = (urlparse(final_url).hostname or "").lower()
    if not h1 or not h2:
        return False
    return _registrable_domain(h1) == _registrable_domain(h2)


def _evidence_hash(snippet: str) -> str:
    return hashlib.sha256(snippet.encode("utf-8", errors="ignore")).hexdigest()[:16]


@dataclass
class EnrichedField:
    field: str
    value: object
    source_url: str
    evidence_hash: str
    snippet: str
    confidence: int = 85


@dataclass
class WebsiteEnrichResult:
    url: str
    status: str  # ok | not_modified | robots_blocked | ssrf_blocked | redirect_blocked | dead | error
    http_status: int | None = None
    etag: str | None = None
    last_modified: str | None = None
    fields: list[EnrichedField] = field(default_factory=list)
    error: str | None = None


def parse_website_html(html_text: str, page_url: str) -> list[EnrichedField]:
    """Extract verbatim metadata, links, and screenshots from a ROM website HTML page."""
    soup = BeautifulSoup(html_text, "html.parser")
    results: list[EnrichedField] = []
    seen_fields: set[str] = set()

    def add_field(name: str, val: object, snippet: str, conf: int = 85):
        if name in seen_fields or not val:
            return
        seen_fields.add(name)
        clean_snip = " ".join(str(snippet).split())[:240]
        results.append(
            EnrichedField(
                field=name,
                value=val,
                source_url=page_url,
                evidence_hash=_evidence_hash(clean_snip),
                snippet=clean_snip,
                confidence=conf,
            )
        )

    # 1. JSON-LD structured data
    for script in soup.select('script[type="application/ld+json"]'):
        try:
            ld = json.loads(script.get_text() or "{}")
            items = ld if isinstance(ld, list) else [ld]
            for obj in items:
                if not isinstance(obj, dict):
                    continue
                if obj.get("name") and isinstance(obj["name"], str):
                    add_field("official_name", obj["name"].strip()[:120], obj["name"], 92)
                if obj.get("description") and isinstance(obj["description"], str):
                    desc = obj["description"].strip()[:400]
                    add_field("description", desc, desc, 92)
                logo = obj.get("logo")
                if isinstance(logo, dict):
                    logo = logo.get("url")
                if isinstance(logo, str) and logo.startswith("https://"):
                    add_field("logo_url", logo, logo, 90)
        except Exception:
            continue

    # 2. OpenGraph & standard meta tags
    og_title = soup.select_one('meta[property="og:title"]')
    if og_title and og_title.get("content"):
        t = og_title["content"].strip()[:120]
        add_field("official_name", t, t, 88)

    for sel in ('meta[name="description"]', 'meta[property="og:description"]'):
        el = soup.select_one(sel)
        if el and el.get("content"):
            d = el["content"].strip()[:400]
            if len(d) >= 15:
                add_field("description", d, d, 88)
                break

    if "description" not in seen_fields:
        for p in soup.select("main p, article p, p"):
            txt = p.get_text(" ", strip=True)
            if 40 <= len(txt) <= 450:
                add_field("description", txt[:400], txt, 75)
                break

    # Logo from apple-touch-icon / icon link (hotlink only)
    if "logo_url" not in seen_fields:
        for sel in ('link[rel="apple-touch-icon"]', 'link[rel="icon"]', 'link[rel="shortcut icon"]'):
            el = soup.select_one(sel)
            href = el.get("href") if el else None
            if href:
                abs_url = urljoin(page_url, href)
                if abs_url.startswith("https://") and not abs_url.lower().endswith(".svg"):
                    add_field("logo_url", abs_url, abs_url, 80)
                    break

    # 3. Verbatim outbound links (Telegram, GitHub, XDA, Donate)
    anchors = [a.get("href") or "" for a in soup.find_all("a", href=True)]
    joined_links = "\n".join(urljoin(page_url, h) for h in anchors if h)
    for key, pat in _SOCIAL_PATTERNS.items():
        m = pat.search(joined_links)
        if m:
            u = m.group(0).rstrip(".,);")
            if u.startswith("https://"):
                add_field(f"{key}_url", u, u, 85)

    return results


async def _rate_limit_host(host: str) -> None:
    now = time.monotonic()
    last = _HOST_LAST_REQ.get(host, 0.0)
    wait = 1.0 - (now - last)
    if wait > 0:
        await asyncio.sleep(wait)
    _HOST_LAST_REQ[host] = time.monotonic()


async def _check_robots(client: httpx.AsyncClient, url: str) -> bool:
    parsed = urlparse(url)
    base = f"{parsed.scheme}://{parsed.netloc}"
    if base not in _ROBOTS_CACHE:
        rp = RobotFileParser()
        try:
            await _rate_limit_host(parsed.netloc)
            resp = await client.get(f"{base}/robots.txt", headers={"User-Agent": USER_AGENT})
            if resp.status_code == 200:
                rp.parse(resp.text.splitlines())
                _ROBOTS_CACHE[base] = rp
            else:
                _ROBOTS_CACHE[base] = None
        except Exception:
            _ROBOTS_CACHE[base] = None
    cached = _ROBOTS_CACHE.get(base)
    if cached is None:
        return True
    return cached.can_fetch(USER_AGENT, url)


async def enrich_website(
    url: str,
    etag: str | None = None,
    last_modified: str | None = None,
    resolve_dns: bool = True,
) -> WebsiteEnrichResult:
    """Fetch a ROM website safely (robots.txt, 1 req/s, same-domain redirect, SSRF guard) and extract verbatim fields."""
    if not is_safe_public_https_url(url, resolve_dns=resolve_dns):
        return WebsiteEnrichResult(url=url, status="ssrf_blocked", error="URL failed HTTPS/public-IP safety check")

    parsed = urlparse(url)
    headers = {"User-Agent": USER_AGENT}
    if etag:
        headers["If-None-Match"] = etag
    if last_modified:
        headers["If-Modified-Since"] = last_modified

    try:
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
            allowed = await _check_robots(client, url)
            if not allowed:
                return WebsiteEnrichResult(url=url, status="robots_blocked", error="Disallowed by robots.txt")

            await _rate_limit_host(parsed.netloc)
            resp = await client.get(url, headers=headers)
            final_url = str(resp.url)
            if not is_safe_public_https_url(final_url, resolve_dns=resolve_dns):
                return WebsiteEnrichResult(url=url, status="ssrf_blocked", error="Redirected to unsafe host")
            if not is_same_registrable_redirect(url, final_url):
                return WebsiteEnrichResult(
                    url=url,
                    status="redirect_blocked",
                    http_status=resp.status_code,
                    error=f"Cross-domain redirect blocked ({final_url})",
                )
            if resp.status_code == 304:
                return WebsiteEnrichResult(url=url, status="not_modified", http_status=304)
            if resp.status_code >= 400:
                return WebsiteEnrichResult(
                    url=url,
                    status="dead",
                    http_status=resp.status_code,
                    error=f"HTTP {resp.status_code}",
                )

            fields = parse_website_html(resp.text, final_url)
            return WebsiteEnrichResult(
                url=url,
                status="ok",
                http_status=resp.status_code,
                etag=resp.headers.get("etag"),
                last_modified=resp.headers.get("last-modified"),
                fields=fields,
            )
    except Exception as e:
        return WebsiteEnrichResult(url=url, status="error", error=str(e))
