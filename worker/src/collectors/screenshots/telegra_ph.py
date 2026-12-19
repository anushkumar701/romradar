import re
from bs4 import BeautifulSoup
from src.collectors.screenshots.safety import safe_fetch_text


def parse_telegraph_html(html: str) -> list[str]:
    soup = BeautifulSoup(html, "html.parser")
    urls: list[str] = []
    for img in soup.find_all("img"):
        src = img.get("src") or ""
        if not src:
            continue
        if src.startswith("/"):
            src = f"https://telegra.ph{src}"
        elif src.startswith("http://"):
            src = "https://" + src[7:]
        if src.startswith("https://") and src not in urls:
            urls.append(src)
        if len(urls) >= 8:
            break
    return urls


async def resolve_telegraph(url: str) -> list[str]:
    html = await safe_fetch_text(url)
    if not html:
        return []
    return parse_telegraph_html(html)
