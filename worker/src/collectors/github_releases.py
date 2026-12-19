import logging
import httpx
from src.collectors.base import CollectedPost
from src.config import settings

logger = logging.getLogger(__name__)


async def collect_github_releases(source: dict) -> list[CollectedPost]:
    """Fetches recent releases from a GitHub repository (owner/repo)."""
    repo = source.get("external_id")
    if not repo or "/" not in repo:
        return []

    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "ROMRadar-Collector/1.0",
    }
    if settings.github_token:
        headers["Authorization"] = f"Bearer {settings.github_token}"

    url = f"https://api.github.com/repos/{repo}/releases?per_page=10"
    posts: list[CollectedPost] = []

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(url, headers=headers)
            if resp.status_code == 404:
                logger.warning("GitHub repo not found: %s", repo)
                return []
            resp.raise_for_status()
            releases = resp.json()

        for rel in releases:
            if rel.get("draft"):
                continue
            assets_lines = []
            for asset in rel.get("assets", []):
                assets_lines.append(
                    f"- {asset.get('name')}: {asset.get('browser_download_url')}"
                )
            raw_text = (
                f"GitHub Release: {rel.get('name') or rel.get('tag_name')}\n"
                f"Repo: {repo}\n"
                f"Tag: {rel.get('tag_name')}\n"
                f"Published: {rel.get('published_at')}\n\n"
                f"{rel.get('body') or ''}\n\n"
                f"Assets:\n" + "\n".join(assets_lines)
            )
            posts.append(
                CollectedPost(
                    source_id=source["id"],
                    external_post_id=str(rel["id"]),
                    post_url=rel.get("html_url") or source["url"],
                    raw_text=raw_text,
                    extra={"tag": rel.get("tag_name"), "assets": rel.get("assets", [])},
                )
            )
    except Exception as e:
        logger.warning("GitHub collection failed for %s: %s", repo, e)

    return posts
