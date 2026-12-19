from pathlib import Path
import pytest
from src.ai.extractor import ExtractedRelease, extract_release_info, extract_structured_fallback
from src.ai.prefilter import should_process_post
from src.collectors.grapheneos import parse_grapheneos_channel_text
from src.pipeline.deduplicator import compute_content_hash, is_duplicate_release
from src.pipeline.discovery import discover_candidate_sources
from src.pipeline.verifier import calculate_confidence_and_status
from src.pipeline.verify_codename import verify_codename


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

    # Unverified link -> held
    score2, status2, _ = calculate_confidence_and_status(ext, device, 90, False, "HTTP 404")
    assert status2 == "held"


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


def test_verify_codename_stone_vs_moonstone_and_multidevice_unproven():
    moonstone = {"id": 3, "codename": "moonstone", "aliases": ["stone"]}
    marble = {"id": 4, "codename": "marble", "aliases": []}
    sunstone = {"id": 5, "codename": "sunstone", "aliases": []}
    all_devs = [moonstone, marble, sunstone]

    # stone alias matches moonstone in URL
    st, _ = verify_codename(
        moonstone,
        all_devs,
        "https://sourceforge.net/projects/crdroid/files/stone/crDroid-15-stone.zip/download",
        "crDroid 15 for stone",
    )
    assert st == "verified"

    # stone in URL does NOT verify sunstone (conflict with moonstone alias)
    st_sun, _ = verify_codename(
        sunstone,
        all_devs,
        "https://sourceforge.net/projects/crdroid/files/stone/crDroid-15-stone.zip/download",
        "crDroid 15 build",
    )
    assert st_sun == "conflict"

    # Multi-device source with unproven codename -> unverified -> pending_review
    st_unp, _ = verify_codename(
        marble,
        all_devs,
        "https://sourceforge.net/projects/evolution-x/files/rom.zip",
        "New Evolution X update is out!",
        source_is_single_device=False,
    )
    assert st_unp == "unverified"

    ext = ExtractedRelease(
        is_rom_related=True,
        announcement_type="new_release",
        rom_name="Evolution X",
        codenames=["marble"],
        android_version="15",
        rom_version="10.7",
        download_url="https://sourceforge.net/projects/evolution-x/files/rom.zip",
    )
    _, pub_status, _ = calculate_confidence_and_status(ext, marble, 90, True, "HTTP 200 OK", codename_status=st_unp)
    assert pub_status == "held"

    # Missing android_version -> held even when codename is verified
    ext_no_android = ExtractedRelease(
        is_rom_related=True,
        announcement_type="new_release",
        rom_name="Evolution X",
        codenames=["marble"],
        android_version=None,
        rom_version="10.7",
        download_url="https://sourceforge.net/projects/evolution-x/files/marble/rom.zip",
    )
    _, pub_status2, _ = calculate_confidence_and_status(ext_no_android, marble, 90, True, "HTTP 200 OK", codename_status="verified")
    assert pub_status2 == "held"


def test_structured_fallback_detects_multiple_devices():
    known = ["veux", "peux", "marble", "shiba", "salami", "spacewar"]
    samples = [
        ("Evolution X 10.7 for POCO F5 (marble)\nAndroid 15 | 2025-11-01\nhttps://sourceforge.net/projects/evolution-x/files/marble/EvolutionX-15.0-20251101-marble-10.7.zip/download", "marble"),
        ("crDroid 11.5 Official | Pixel 8 (shiba)\nAndroid 15\nhttps://sourceforge.net/projects/crdroid/files/shiba/11.x/crDroidAndroid-15.0-20250610-shiba-v11.5.zip/download", "shiba"),
        ("LineageOS 22.1 for OnePlus 11 (salami)\nAndroid 15\nhttps://download.lineageos.org/builds/salami/lineage-22.1-20250512-nightly-salami-signed.zip", "salami"),
        ("DerpFest v15.2 for Nothing Phone 1 (spacewar)\nhttps://sourceforge.net/projects/derpfest/files/spacewar/DerpFest-v15.2-20250401-spacewar.zip/download", "spacewar"),
    ]
    for text, expected in samples:
        ext = extract_structured_fallback(text, "Multi-Device Channel", known_codenames=known)
        assert ext is not None
        assert expected in ext.codenames


FIXTURES_DIR = Path(__file__).parent / "fixtures"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "filename,expected_rom,expected_codename,expected_android,expected_status",
    [
        ("sample_1_evox_veux.txt", "Evolution X", "veux", "15", "official"),
        ("sample_2_crdroid_marble.txt", "crDroid", "marble", "15", "official"),
        ("sample_3_pixelos_shiba.txt", "PixelOS", "shiba", "15", "official"),
        ("sample_4_lineage_salami.txt", "LineageOS", "salami", "15", "official"),
        ("sample_5_hyperos_port_veux.txt", "HyperOS", "veux", "15", "unofficial"),
    ],
)
async def test_fixture_posts_parse_without_ai(
    filename, expected_rom, expected_codename, expected_android, expected_status
):
    raw_text = (FIXTURES_DIR / filename).read_text(encoding="utf-8")
    known = ["veux", "peux", "marble", "shiba", "salami"]
    ext = await extract_release_info(
        raw_text, "Test Channel", known_codenames=known, use_ai=False
    )
    assert ext is not None
    assert ext.rom_name == expected_rom
    assert expected_codename in ext.codenames
    assert ext.android_version == expected_android
    assert ext.official_status == expected_status


def test_rom_alias_normalization_and_short_token_safety():
    catalog = [
        {"name": "Project Elixir", "aliases": ["Elixir", "ElixirOS"]},
        {"name": "Pixel Experience", "aliases": ["PixelExperience", "PE"]},
        {"name": "Superior OS", "aliases": ["SuperiorOS"]},
    ]
    elixir_post = "ElixirOS 4.2 Official for marble\nAndroid 14\nhttps://sourceforge.net/projects/project-elixir/files/marble/Elixir-marble.zip/download"
    ext1 = extract_structured_fallback(elixir_post, "Elixir Updates", known_codenames=["marble"], known_roms=catalog)
    assert ext1 is not None and ext1.rom_name == "Project Elixir"

    # "Superior" contains "pe" substring, must NOT match "PE" (Pixel Experience)
    sup_post = "Superior OS 14 for veux\nAndroid 14\nhttps://sourceforge.net/projects/superioros/files/veux/SuperiorOS-veux.zip/download"
    ext2 = extract_structured_fallback(sup_post, "Superior Updates", known_codenames=["veux"], known_roms=catalog)
    assert ext2 is not None and ext2.rom_name == "Superior OS"

    pe_post = "PE 14 Plus for veux\nAndroid 14\nhttps://sourceforge.net/projects/pixelexperience/files/veux/PE-14-veux.zip/download"
    ext3 = extract_structured_fallback(pe_post, "PE Updates", known_codenames=["veux"], known_roms=catalog)
    assert ext3 is not None and ext3.rom_name == "Pixel Experience"


def test_grapheneos_adapter_fixture():
    raw = (FIXTURES_DIR / "grapheneos_shiba_stable.txt").read_text(encoding="utf-8")
    posts = parse_grapheneos_channel_text(
        raw,
        {"id": 999, "name": "GrapheneOS Official Stable (shiba)"},
        expected_codename="shiba",
    )
    assert len(posts) == 1
    sr = posts[0].extra["structured_release"]
    assert sr["rom_name"] == "GrapheneOS"
    assert sr["codenames"] == ["shiba"]
    assert sr["rom_version"] == "2026121600"
    assert sr["build_date"] == "2026-12-16"
    assert sr["download_url"] == "https://grapheneos.org/install/web"
    assert sr["official_status"] == "official"


def test_extract_codenames_from_url_paths():
    from src.collectors.rss_web import extract_codenames_from_url

    known = ["veux", "peux", "bitra", "pong", "spacewar"]
    assert extract_codenames_from_url(
        "https://sourceforge.net/projects/derpfest/files/bitra/DerpFest-14-bitra.zip/download",
        known,
    ) == ["bitra"]
    assert extract_codenames_from_url(
        "https://sourceforge.net/projects/infinity-x/files/Pong/15/Project_Infinity-X-2.8-Pong.zip/download",
        known,
    ) == ["pong"]
    assert extract_codenames_from_url(
        "https://sourceforge.net/projects/spidey/files/lunaris/veux/13-12-2026/Lunaris-AOSP-veux.zip/download",
        known,
    ) == ["veux"]
