import re

TG_LINK_RE = re.compile(r"(?:https?://)?t\.me/([a-zA-Z0-9_]{5,32})(?:/\d+)?")
GH_REPO_RE = re.compile(r"https?://github\.com/([a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+)")
SF_RSS_RE = re.compile(r"https?://sourceforge\.net/projects/([a-zA-Z0-9_.-]+)")


def discover_candidate_sources(raw_text: str) -> list[dict]:
    """
    Extracts potential new Telegram channels, GitHub repos, and SourceForge projects
    mentioned in announcements for admin review.
    """
    discovered: list[dict] = []
    seen_urls: set[str] = set()

    for match in TG_LINK_RE.findall(raw_text):
        lower = match.lower()
        if lower in ("joinchat", "addstickers", "share", "s"):
            continue
        url = f"https://t.me/{match}"
        if url not in seen_urls:
            seen_urls.add(url)
            discovered.append(
                {
                    "type": "telegram_channel",
                    "name": f"Telegram @{match}",
                    "url": url,
                    "external_id": f"@{match}",
                }
            )

    for repo in GH_REPO_RE.findall(raw_text):
        clean_repo = repo.rstrip("/.")
        url = f"https://github.com/{clean_repo}"
        if url not in seen_urls:
            seen_urls.add(url)
            discovered.append(
                {
                    "type": "github_repo",
                    "name": f"GitHub {clean_repo}",
                    "url": url,
                    "external_id": clean_repo,
                }
            )

    for proj in SF_RSS_RE.findall(raw_text):
        url = f"https://sourceforge.net/projects/{proj}/rss"
        if url not in seen_urls:
            seen_urls.add(url)
            discovered.append(
                {
                    "type": "sourceforge",
                    "name": f"SourceForge {proj}",
                    "url": url,
                    "external_id": proj,
                }
            )

    return discovered
