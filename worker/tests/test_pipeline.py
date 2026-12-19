from src.ai.extractor import ExtractedRelease, extract_structured_fallback
from src.ai.prefilter import should_process_post
from src.pipeline.deduplicator import compute_content_hash, is_duplicate_release
from src.pipeline.discovery import discover_candidate_sources
from src.pipeline.verifier import calculate_confidence_and_status


def test_prefilter_skips_casual_chat():
    assert should_process_post("hey bro") is False
    assert should_process_post("thanks for the help!") is False
    assert should_process_post("Anyone know when the next update drops?") is False


def test_prefilter_accepts_rom_post():
    post = (
        "crDroid 10.9 Official for POCO X4 Pro 5G (veux/peux)\n"
        "Android 14 | Build Date: 2026-12-01\n"
        "Download: https://sourceforge.net/projects/crdroid/files/veux/test.zip"
    )
    assert should_process_post(post) is True


def test_deduplicator_detects_url_and_build_match():
    existing = [
        {
            "id": 42,
            "download_url": "https://sourceforge.net/projects/crdroid/files/veux/rom.zip/",
            "build_date": "2026-12-01",
            "rom_version": "10.9",
            "variant": "vanilla",
        }
    ]
    assert is_duplicate_release(
        {"download_url": "https://sourceforge.net/projects/crdroid/files/veux/rom.zip"},
        existing,
    ) == 42
    assert is_duplicate_release(
        {"build_date": "2026-12-01", "rom_version": "10.9", "variant": "unknown"},
        existing,
    ) == 42
    assert is_duplicate_release(
        {"build_date": "2026-12-10", "rom_version": "11.0", "variant": "gapps"},
        existing,
    ) is None


def test_content_hash_normalizes_whitespace():
    h1 = compute_content_hash("LineageOS 21.0\n  veux  build")
    h2 = compute_content_hash("LineageOS 21.0 veux build")
    assert h1 == h2


def test_discovery_extracts_tg_github_sourceforge():
    text = (
        "Join https://t.me/veux_updates and check "
        "https://github.com/LineageOS/android_device_xiaomi_veux "
        "or https://sourceforge.net/projects/evolution-x/files"
    )
    found = discover_candidate_sources(text)
    urls = {c["url"] for c in found}
    assert "https://t.me/veux_updates" in urls
    assert "https://github.com/LineageOS/android_device_xiaomi_veux" in urls
    assert "https://sourceforge.net/projects/evolution-x/rss" in urls


def test_confidence_scoring_and_official_guard():
    ext = ExtractedRelease(
        is_rom_related=True,
        announcement_type="new_release",
        rom_name="Evolution X",
        codenames=["veux"],
        android_version="14",
        rom_version="9.5",
        build_date="2026-12-01",
        official_status="official",
        download_url="https://sourceforge.net/projects/evolution-x/files/veux/rom.zip",
    )
    device = {"id": 1, "codename": "veux", "aliases": ["peux"]}
    score, status, _ = calculate_confidence_and_status(ext, device, 90, True, "HTTP 200 OK")
    assert score >= 80
    assert status == "auto_published"

    # Unverified link -> pending_review
    score2, status2, _ = calculate_confidence_and_status(ext, device, 90, False, "HTTP 404")
    assert status2 == "pending_review"


def test_structured_fallback_ignores_img_and_extracts_version():
    img_post = "Title: /veux/15/dtbo/dtbo.img\nLink: https://sourceforge.net/projects/evolution-x/files/veux/15/dtbo/dtbo.img/download"
    assert extract_structured_fallback(img_post, "SourceForge — Evolution X (veux)") is None

    rom_post = (
        "Title: /veux/15/EvolutionX-15.0-20250610-veux-10.7-Official.zip\n"
        "Link: https://sourceforge.net/projects/evolution-x/files/veux/15/EvolutionX-15.0-20250610-veux-10.7-Official.zip/download"
    )
    ext = extract_structured_fallback(rom_post, "SourceForge — Evolution X (veux)")
    assert ext is not None
    assert ext.rom_name == "Evolution X"
    assert ext.android_version == "15"
    assert ext.rom_version == "10.7"
    assert ext.build_date == "2025-06-10"
    assert ext.official_status == "official"
