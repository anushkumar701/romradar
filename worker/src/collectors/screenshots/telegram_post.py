import re
from src.collectors.screenshots.safety import safe_fetch_text


def parse_telegram_embed_html(html: str) -> list[str]:
    urls: list[str] = []
    for m in re.finditer(
        r"tgme_widget_message_photo_wrap[^>]*style=\"[^\"]*background-image:url\('(https://[^']+)'\)",
        html,
    ):
        u = m.group(1)
        if u not in urls:
            urls.append(u)
        if len(urls) >= 8:
            break
    return urls


async def resolve_telegram_post(url: str) -> list[str]:
    embed_url = url.split("?")[0].rstrip("/") + "?embed=1"
    html = await safe_fetch_text(embed_url)
    if not html:
        return []
    return parse_telegram_embed_html(html)
