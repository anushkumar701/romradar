from src.collectors.ota.lineageos import parse_lineageos_builds
from src.collectors.ota.crdroid import parse_crdroid_ota
from src.collectors.ota.evox import parse_evox_ota


def test_parse_lineageos_builds():
    sample = [
        {
            "date": "2026-12-15",
            "datetime": 1797309311,
            "version": "24.0",
            "files": [
                {
                    "filename": "lineage-24.0-20261215-nightly-marble-signed.zip",
                    "sha256": "abc123",
                    "size": 1854106671,
                    "url": "https://mirrorbits.lineageos.org/full/marble/20261215/lineage-24.0-20261215-nightly-marble-signed.zip",
                }
            ],
        }
    ]
    src = {"id": 10, "url": "https://download.lineageos.org/api/v2/devices/marble/builds", "metadata": {}}
    posts = parse_lineageos_builds(sample, src)
    assert len(posts) == 1
    sr = posts[0].extra["structured_release"]
    assert sr["rom_name"] == "LineageOS"
    assert sr["codenames"] == ["marble"]
    assert sr["android_version"] == "17"
    assert sr["rom_version"] == "24.0"
    assert sr["changelog_source"] == "none"
    assert sr["changelog"] is None


def test_parse_crdroid_ota():
    sample = {
        "response": [
            {
                "maintainer": "TestDev",
                "device": "Poco F5",
                "filename": "crDroidAndroid-15.0-20251009-marble-v11.0.zip",
                "download": "https://sourceforge.net/projects/crdroid/files/marble/11.x/crDroidAndroid-15.0-20251009-marble-v11.0.zip/download",
                "timestamp": 1760000000,
                "sha256": "deadbeef",
                "size": 1500000000,
                "version": "11.0",
            }
        ]
    }
    src = {"id": 11, "url": "https://raw.githubusercontent.com/crdroidandroid/android_vendor_crDroidOTA/15.0/marble.json", "metadata": {}}
    posts = parse_crdroid_ota(sample, src)
    assert len(posts) == 1
    sr = posts[0].extra["structured_release"]
    assert sr["rom_name"] == "crDroid"
    assert sr["codenames"] == ["marble"]
    assert sr["android_version"] == "15"
    assert sr["rom_version"] == "11.0"


def test_parse_evox_ota():
    sample = {
        "response": [
            {
                "maintainer": "Joey Huab",
                "device": "Poco F5",
                "filename": "EvolutionX-15.0-20250101-marble-v10.2-Official.zip",
                "download": "https://sourceforge.net/projects/evolution-x/files/marble/15/EvolutionX-15.0-20250101-marble-v10.2-Official.zip/download",
                "timestamp": 1735700000,
                "sha256": "cafe1234",
                "size": 2100000000,
                "version": "10.2",
            }
        ]
    }
    src = {"id": 12, "url": "https://raw.githubusercontent.com/Evolution-X/OTA/vic/builds/marble.json", "metadata": {}}
    posts = parse_evox_ota(sample, src)
    assert len(posts) == 1
    sr = posts[0].extra["structured_release"]
    assert sr["rom_name"] == "Evolution X"
    assert sr["codenames"] == ["marble"]
    assert sr["android_version"] == "15"
    assert sr["rom_version"] == "10.2"


def test_parse_infinityx_ota():
    from src.collectors.ota.infinityx import parse_infinityx_ota

    sample = {
        "response": [
            {
                "filename": "Project_Infinity-X-2.9-marble-15.05.2025-GAPPS-OFFICIAL.zip",
                "download": "https://sourceforge.net/projects/infinity-x/files/marble/15/gapps/Project_Infinity-X-2.9-marble-15.05.2025-GAPPS-OFFICIAL.zip",
                "timestamp": 1747267200,
                "md5": "abcd1234",
                "size": 2500000000,
                "version": "2.9",
            }
        ]
    }
    src = {
        "id": 13,
        "url": "https://raw.githubusercontent.com/ProjectInfinity-X/official_devices/17/gapps/marble.json",
        "metadata": {},
    }
    posts = parse_infinityx_ota(sample, src)
    assert len(posts) == 1
    sr = posts[0].extra["structured_release"]
    assert sr["rom_name"] == "Project Infinity-X"
    assert sr["codenames"] == ["marble"]
    assert sr["android_version"] == "15"
    assert sr["rom_version"] == "2.9"
    assert sr["build_date"] == "2025-05-15"
    assert sr["variant"] == "gapps"
