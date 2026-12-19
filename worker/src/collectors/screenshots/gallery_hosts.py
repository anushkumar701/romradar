from bs4 import BeautifulSoup
from src.collectors.screenshots.safety import safe_fetch_text


def parse_gallery_host_html(html: str, host: str) -> list[str]:
    soup = BeautifulSoup(html, "html.parser")
    urls: list[str] = []
    if "postimg" in host:
        img = soup.select_one("img#main-image") or soup.select_one("meta[property='og:image']")
        if img:
            u = img.get("src") or img.get("content") or ""
            if u.startswith("https://"):
                urls.append(u)
    elif "ibb.co" in host:
        img = soup.select_one("#image-viewer-container img") or soup.select_one("meta[property='og:image']")
        if img:
            u = img.get("src") or img.get("content") or ""
            if u.startswith("https://"):
                urls.append(u)
    return urls[:8]


async def resolve_gallery_host(url: str, host: str) -> list[str]:
    html = await safe_fetch_text(url)
    if not html:
        return []
    return parse_gallery_host_html(html, host)
