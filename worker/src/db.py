import json
import re
from datetime import datetime, timezone
import psycopg
from psycopg.rows import dict_row

from src.config import settings


def get_conn():
    if not settings.database_url:
        raise RuntimeError("DATABASE_URL is not configured")
    return psycopg.connect(settings.database_url, row_factory=dict_row)


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or "unknown-rom"


def fetch_active_sources(conn) -> list[dict]:
    with conn.cursor() as cur:
        cur.execute("SELECT * FROM sources WHERE is_active = true ORDER BY id ASC")
        return cur.fetchall()


def fetch_all_devices(conn) -> list[dict]:
    with conn.cursor() as cur:
        cur.execute("SELECT * FROM devices WHERE is_active = true")
        return cur.fetchall()


def fetch_known_post_ids(conn, source_id: int) -> list[str]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT external_post_id FROM source_posts WHERE source_id = %s AND is_deleted = false ORDER BY id DESC LIMIT 30",
            (source_id,),
        )
        return [r["external_post_id"] for r in cur.fetchall()]


def mark_source_checked(conn, source_id: int, last_message_id: str | None = None):
    with conn.cursor() as cur:
        if last_message_id:
            cur.execute(
                "UPDATE sources SET last_checked_at = NOW(), last_message_id = %s WHERE id = %s",
                (last_message_id, source_id),
            )
        else:
            cur.execute(
                "UPDATE sources SET last_checked_at = NOW() WHERE id = %s",
                (source_id,),
            )


def get_source_post(conn, source_id: int, external_post_id: str) -> dict | None:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT * FROM source_posts WHERE source_id = %s AND external_post_id = %s",
            (source_id, external_post_id),
        )
        return cur.fetchone()


def mark_source_post_deleted(conn, source_id: int, external_post_id: str):
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE source_posts SET is_deleted = true WHERE source_id = %s AND external_post_id = %s RETURNING release_id",
            (source_id, external_post_id),
        )
        row = cur.fetchone()
        if row and row["release_id"]:
            cur.execute(
                "INSERT INTO release_history (release_id, change_type, diff_summary, actor) VALUES (%s, %s, %s, %s)",
                (
                    row["release_id"],
                    "source_deleted",
                    json.dumps({"source_id": source_id, "external_post_id": external_post_id}),
                    "worker",
                ),
            )


def upsert_discovered_source(conn, candidate: dict):
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO sources (type, name, url, external_id, reliability_score, discovery_method, is_active)
            VALUES (%s, %s, %s, %s, 50, 'auto_discovered', false)
            ON CONFLICT (url) DO NOTHING
            """,
            (candidate["type"], candidate["name"], candidate["url"], candidate["external_id"]),
        )


def log_automation(conn, run_id: str, stage: str, message: str, level: str = "info", source_id: int | None = None, details: dict | None = None):
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO automation_logs (run_id, stage, level, source_id, message, details)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            (run_id, stage, level, source_id, message, json.dumps(details or {})),
        )


def _infer_category_slugs(rom_name: str) -> list[str]:
    low = rom_name.lower()
    if "hyperos" in low or "miui" in low or "xiaomi.eu" in low:
        return ["hyperos-based", "performance-focused"]
    if "lineage" in low:
        return ["lineageos-based", "privacy-focused", "lightweight"]
    if "crdroid" in low or "alphadroid" in low or "rising" in low:
        return ["lineageos-based", "performance-focused"]
    if "pixel" in low or "evolution" in low:
        return ["pixel-based", "aosp-based"]
    if "coloros" in low or "oxygenos" in low:
        return ["performance-focused"]
    return ["aosp-based", "lightweight"]


def _infer_brand_name(device_name: str) -> str:
    low = device_name.lower()
    for prefix, brand in [
        ("poco", "POCO"),
        ("redmi", "Redmi"),
        ("xiaomi", "Xiaomi"),
        ("oneplus", "OnePlus"),
        ("pixel", "Google Pixel"),
        ("google", "Google Pixel"),
        ("samsung", "Samsung"),
        ("galaxy", "Samsung"),
        ("nothing", "Nothing"),
        ("realme", "Realme"),
        ("moto", "Motorola"),
        ("asus", "ASUS"),
        ("rog", "ASUS"),
        ("sony", "Sony"),
        ("fairphone", "Fairphone"),
    ]:
        if prefix in low:
            return brand
    return "Other"


def ensure_brand_and_device(conn, device_name: str | None, codename: str | None) -> dict | None:
    if not device_name or not codename:
        return None
    name_clean = device_name.strip()
    code_clean = codename.strip().lower()
    if (
        not name_clean
        or name_clean.lower() in {"unknown", "n/a", "none"}
        or not re.fullmatch(r"[a-z0-9_]{2,16}", code_clean)
        or code_clean in {"unknown", "android", "gapps", "vanilla", "official", "unofficial", "aosp", "hyperos"}
    ):
        return None

    brand_name = _infer_brand_name(name_clean)
    brand_slug = slugify(brand_name)
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO brands (name, slug) VALUES (%s, %s) ON CONFLICT (slug) DO NOTHING",
            (brand_name, brand_slug),
        )
        cur.execute("SELECT id FROM brands WHERE slug = %s", (brand_slug,))
        brand_row = cur.fetchone()
        if not brand_row:
            return None

        cur.execute(
            """
            INSERT INTO devices (brand_id, name, codename, aliases, is_active)
            VALUES (%s, %s, %s, '[]'::jsonb, true)
            ON CONFLICT (codename) DO NOTHING
            """,
            (brand_row["id"], name_clean[:120], code_clean),
        )
        cur.execute(
            "SELECT id, name, codename, aliases FROM devices WHERE codename = %s",
            (code_clean,),
        )
        return cur.fetchone()


def ensure_rom_project(conn, rom_name: str) -> int:
    slug = slugify(rom_name)
    with conn.cursor() as cur:
        cur.execute("SELECT id FROM rom_projects WHERE slug = %s", (slug,))
        row = cur.fetchone()
        if row:
            return row["id"]
        cur.execute(
            "INSERT INTO rom_projects (name, slug) VALUES (%s, %s) RETURNING id",
            (rom_name, slug),
        )
        rom_id = cur.fetchone()["id"]
        for cat_slug in _infer_category_slugs(rom_name):
            cur.execute(
                """
                INSERT INTO rom_project_categories (rom_project_id, category_id)
                SELECT %s, id FROM categories WHERE slug = %s
                ON CONFLICT DO NOTHING
                """,
                (rom_id, cat_slug),
            )
        return rom_id


def ensure_device_rom(conn, device_id: int, rom_project_id: int, official_status: str, codenames: list[str]) -> int:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT id FROM device_roms WHERE device_id = %s AND rom_project_id = %s",
            (device_id, rom_project_id),
        )
        row = cur.fetchone()
        if row:
            return row["id"]
        cur.execute(
            """
            INSERT INTO device_roms (device_id, rom_project_id, official_status, lifecycle_status, supported_codenames, last_verified_at)
            VALUES (%s, %s, %s, 'active', %s, NOW())
            RETURNING id
            """,
            (device_id, rom_project_id, official_status, json.dumps(codenames)),
        )
        return cur.fetchone()["id"]


def get_existing_releases_for_device_rom(conn, device_rom_id: int) -> list[dict]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT id, download_url, build_date, rom_version, variant FROM releases WHERE device_rom_id = %s",
            (device_rom_id,),
        )
        return cur.fetchall()
