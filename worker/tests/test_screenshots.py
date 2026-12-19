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
