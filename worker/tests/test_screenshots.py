from src.collectors.screenshots.telegra_ph import parse_telegraph_html
from src.collectors.screenshots.telegram_post import parse_telegram_embed_html
from src.collectors.screenshots.github_dir import parse_github_contents_json
from src.collectors.screenshots.gallery_hosts import parse_gallery_host_html
from src.collectors.screenshots.safety import is_allowlisted_screenshot_host


def test_telegraph_parser():
    html = '<html><body><img src="/file/abc123.jpg"><img src="https://telegra.ph/file/def456.png"></body></html>'
    urls = parse_telegraph_html(html)
    assert urls == [
        "https://telegra.ph/file/abc123.jpg",
        "https://telegra.ph/file/def456.png",
    ]


def test_telegram_embed_parser():
    html = """
    <a class="tgme_widget_message_photo_wrap" style="background-image:url('https://cdn4.cdn-telegram.org/file/photo1.jpg')"></a>
    <a class="tgme_widget_message_photo_wrap" style="background-image:url('https://cdn4.cdn-telegram.org/file/photo2.jpg')"></a>
    """
    urls = parse_telegram_embed_html(html)
    assert len(urls) == 2
    assert urls[0] == "https://cdn4.cdn-telegram.org/file/photo1.jpg"


def test_github_contents_parser_filters_non_images():
    payload = '[{"type":"file","name":"README.md","download_url":"https://raw.githubusercontent.com/a/b/main/README.md"},{"type":"file","name":"shot1.png","download_url":"https://raw.githubusercontent.com/a/b/main/shot1.png"}]'
    urls = parse_github_contents_json(payload)
    assert urls == ["https://raw.githubusercontent.com/a/b/main/shot1.png"]


def test_gallery_host_parsers():
    postimg_html = '<html><head><meta property="og:image" content="https://i.postimg.cc/xyz/screen.png"></head></html>'
    assert parse_gallery_host_html(postimg_html, "postimg.cc") == ["https://i.postimg.cc/xyz/screen.png"]

    ibb_html = '<html><body><div id="image-viewer-container"><img src="https://i.ibb.co/abc/shot.jpg"></div></body></html>'
    assert parse_gallery_host_html(ibb_html, "ibb.co") == ["https://i.ibb.co/abc/shot.jpg"]


def test_screenshot_host_allowlist_blocks_ssrf():
    assert is_allowlisted_screenshot_host("https://telegra.ph/file/1.png") is True
    assert is_allowlisted_screenshot_host("http://telegra.ph/file/1.png") is False
    assert is_allowlisted_screenshot_host("https://169.254.169.254/latest/meta-data/") is False
    assert is_allowlisted_screenshot_host("https://localhost:3000/secret.png") is False


def test_collect_album_post_urls_one_vs_eight_photos():
    from types import SimpleNamespace
    from src.collectors.telegram_mtproto import collect_album_post_urls

    single = [SimpleNamespace(id=129, grouped_id=None, photo=object(), media=object())]
    assert collect_album_post_urls(single, "frosty_builds_updates") == {}

    album = [
        SimpleNamespace(id=200 + i, grouped_id=999111, photo=object(), media=object())
        for i in range(8)
    ]
    grouped = collect_album_post_urls(album, "frosty_builds_updates")
    assert len(grouped[999111]) == 8
    assert grouped[999111][0] == "https://t.me/frosty_builds_updates/200"
    assert grouped[999111][-1] == "https://t.me/frosty_builds_updates/207"


def test_telegram_first_time_only_backfill_and_max_seen_id():
    import asyncio
    from datetime import datetime, timezone
    from types import SimpleNamespace
    from src.collectors.telegram_mtproto import collect_telegram_source

    calls = []

    class FakeClient:
        async def get_entity(self, target):
            return SimpleNamespace(username="testchan")

        async def iter_messages(self, entity, min_id=0, limit=30):
            calls.append({"min_id": min_id, "limit": limit})
            # Simulate a photo-only / non-text message with higher ID 500
            yield SimpleNamespace(
                id=500,
                message="",
                entities=None,
                date=datetime(2026, 1, 2, tzinfo=timezone.utc),
                edit_date=None,
                media=object(),
                photo=object(),
                grouped_id=None,
            )

    # 1. First-ever read (no last_message_id): backfills with min_id=0, limit>=100
    src_new = {"id": 1, "external_id": "testchan", "last_message_id": None}
    posts, _ = asyncio.run(collect_telegram_source(FakeClient(), src_new, []))
    assert posts == []
    assert calls[-1]["min_id"] == 0
    assert calls[-1]["limit"] >= 100
    assert src_new["_max_seen_id"] == "500"

    # 2. Subsequent read (last_message_id set): NEVER reads old messages (min_id=500)
    src_existing = {"id": 1, "external_id": "testchan", "last_message_id": "500"}
    asyncio.run(collect_telegram_source(FakeClient(), src_existing, []))
    assert calls[-1]["min_id"] == 500
