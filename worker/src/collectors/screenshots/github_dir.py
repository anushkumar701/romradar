import json
import os
import re
from src.collectors.screenshots.safety import safe_fetch_text

_IMG_EXTS = (".png", ".jpg", ".jpeg", ".webp")


def parse_github_contents_json(text: str) -> list[str]:
    try:
        items = json.loads(text)
    except Exception:
        return []
    if not isinstance(items, list):
        return []
    urls: list[str] = []
    for item in items:
        if not isinstance(item, dict) or item.get("type") != "file":
            continue
        name = (item.get("name") or "").lower()
        dl = item.get("download_url") or ""
        if name.endswith(_IMG_EXTS) and dl.startswith("https://") and dl not in urls:
            urls.append(dl)
        if len(urls) >= 8:
            break
    return urls


async def resolve_github_dir(url: str) -> list[str]:
    m = re.match(
        r"https://github\.com/([^/]+)/([^/]+)/tree/([^/]+)/(.*)",
        url.split("?")[0].rstrip("/"),
    )
    if not m:
        return []
    owner, repo, ref, path = m.groups()
    api_url = f"https://api.github.com/repos/{owner}/{repo}/contents/{path}?ref={ref}"
    headers = {"Accept": "application/vnd.github+json"}
    token = os.environ.get("GITHUB_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    # api.github.com is fetched directly here for GitHub contents
    import httpx
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(api_url, headers=headers)
            if resp.status_code != 200:
                return []
            return parse_github_contents_json(resp.text)
    except Exception:
        return []
