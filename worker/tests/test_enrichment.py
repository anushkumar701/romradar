import asyncio
from unittest.mock import patch

from src.enrichment.website import (
    enrich_website,
    is_safe_public_https_url,
    is_same_registrable_redirect,
    parse_website_html,
)
from src.enrichment.telegram import is_valid_candidate_link, parse_telegram_channel_html
from src.enrichment.provenance import resolve_priority_decision


def test_ssrf_and_same_domain_redirect_guards():
    assert is_safe_public_https_url("https://crdroid.net", resolve_dns=False) is True
    assert is_safe_public_https_url("http://crdroid.net", resolve_dns=False) is False
    assert is_safe_public_https_url("https://127.0.0.1/secret", resolve_dns=False) is False
    assert is_safe_public_https_url("https://169.254.169.254/latest/meta-data/", resolve_dns=False) is False
    assert is_safe_public_https_url("https://localhost/admin", resolve_dns=False) is False

    assert is_same_registrable_redirect("https://crdroid.net/veux", "https://download.crdroid.net/veux") is True
    assert is_same_registrable_redirect("https://crdroid.net/veux", "https://evil.example.com/phish") is False


def test_website_html_parser_jsonld_og_and_links():
    html = """
    <html>
      <head>
        <meta property="og:title" content="crDroid Android" />
        <meta name="description" content="crDroid is designed to increase performance and reliability over stock Android." />
        <link rel="apple-touch-icon" href="/img/logo.png" />
        <script type="application/ld+json">{"@type":"SoftwareApplication","name":"crDroid","logo":"https://crdroid.net/img/logo.png"}</script>
      </head>
      <body>
        <a href="https://t.me/crDroidAndroid">Telegram</a>
        <a href="https://github.com/crdroidandroid">GitHub</a>
        <a href="https://xdaforums.com/t/rom-official.12345/">XDA</a>
      </body>
    </html>
    """
    fields = {f.field: f for f in parse_website_html(html, "https://crdroid.net/")}
    assert fields["official_name"].value == "crDroid"
    assert "performance and reliability" in fields["description"].value
    assert fields["logo_url"].value == "https://crdroid.net/img/logo.png"
    assert fields["telegram_url"].value == "https://t.me/crDroidAndroid"
    assert fields["github_url"].value == "https://github.com/crdroidandroid"
    assert fields["xda_url"].value == "https://xdaforums.com/t/rom-official.12345/"
    assert len(fields["description"].evidence_hash) == 16


def test_enrich_website_respects_robots_and_dead_links():
    class FakeResp:
        def __init__(self, status_code, text="", url="https://example.org/"):
            self.status_code = status_code
            self.text = text
            self.url = url
            self.headers = {}

    async def fake_get_robots_disallow(self, url, **kwargs):
        if url.endswith("/robots.txt"):
            return FakeResp(200, "User-agent: *\nDisallow: /private/\n")
        return FakeResp(200, "<html></html>", url=url)

    with patch("httpx.AsyncClient.get", new=fake_get_robots_disallow):
        res = asyncio.run(enrich_website("https://example.org/private/builds", resolve_dns=False))
    assert res.status == "robots_blocked"

    async def fake_get_404(self, url, **kwargs):
        if url.endswith("/robots.txt"):
            return FakeResp(404, "")
        return FakeResp(404, "Not Found", url=url)

    with patch("httpx.AsyncClient.get", new=fake_get_404):
        res_dead = asyncio.run(enrich_website("https://example.org/rom", resolve_dns=False))
    assert res_dead.status == "dead"
    assert res_dead.http_status == 404


def test_telegram_channel_parser_and_candidate_links():
    html = """
    <div class="tgme_channel_info_header_title">PixelOS Official</div>
    <div class="tgme_channel_info_description">
      Official updates. Website: <a href="https://pixelos.net">pixelos.net</a>
      Evil: <a href="http://insecure.local/x">bad</a>
    </div>
    <img class="tgme_page_photo_image" src="https://cdn5.telesco.pe/file/avatar.jpg" />
    <div class="tgme_widget_message_pinned">
      <div class="tgme_widget_message_text">Source: <a href="https://github.com/PixelOS-AOSP">GitHub</a></div>
    </div>
    """
    res = parse_telegram_channel_html(html, "https://t.me/PixelOSOfficial", "PixelOSOfficial")
    assert res.status == "ok"
    by_field = {f.field: f.value for f in res.fields}
    assert by_field["official_name"] == "PixelOS Official"
    assert by_field["logo_url"] == "https://cdn5.telesco.pe/file/avatar.jpg"
    assert "https://pixelos.net" in res.candidate_links
    assert "https://github.com/PixelOS-AOSP" in res.candidate_links
    assert is_valid_candidate_link("http://insecure.local/x") is False


def test_provenance_priority_and_conflict_resolution():
    # Empty -> active
    assert resolve_priority_decision(None, None, "community_group", "Desc A") == "insert_active"
    # Higher-priority official website already active -> community group disagrees -> conflict (never overwrite)
    assert resolve_priority_decision("official_website", "Official Desc", "community_group", "Group Desc") == "conflict"
    # Official website supersedes community group
    assert resolve_priority_decision("community_group", "Group Desc", "official_website", "Official Desc") == "supersede"
    # Same value refreshes timestamp
    assert resolve_priority_decision("official_website", "Official Desc", "official_website", "Official Desc") == "refresh"
