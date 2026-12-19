import argparse
import json
import logging
from pathlib import Path
from typing import Literal
import yaml
from pydantic import BaseModel, Field, HttpUrl

from src.db import slugify

logger = logging.getLogger(__name__)

DEFAULT_DEVICES_YML = Path(__file__).resolve().parents[2] / "data" / "devices.yml"


class SourceEntry(BaseModel):
    type: Literal[
        "ota_json",
        "github_repo",
        "sourceforge",
        "xda",
        "website",
        "telegram_channel",
        "telegram_group",
    ]
    name: str = Field(min_length=2, max_length=160)
    url: HttpUrl
    external_id: str | None = None
    reliability_score: int = Field(default=85, ge=0, le=100)


class DeviceEntry(BaseModel):
    brand: str = Field(min_length=2, max_length=60)
    name: str = Field(min_length=2, max_length=120)
    codename: str = Field(pattern=r"^[a-z0-9_]{2,32}$")
    aliases: list[str] = Field(default_factory=list)
    marketing_names: list[str] = Field(default_factory=list)
    sources: list[SourceEntry] = Field(default_factory=list)


class DeviceCatalog(BaseModel):
    devices: list[DeviceEntry]


def load_and_validate_catalog(path: Path = DEFAULT_DEVICES_YML) -> DeviceCatalog:
    raw = yaml.safe_load(path.read_text(encoding="utf-8"))
    return DeviceCatalog.model_validate(raw)


def sync_devices_from_yaml(conn, path: Path = DEFAULT_DEVICES_YML) -> int:
    if not path.exists():
        logger.warning("Catalog %s not found; skipping sync.", path)
        return 0

    catalog = load_and_validate_catalog(path)
    synced = 0
    with conn.cursor() as cur:
        for dev in catalog.devices:
            brand_slug = slugify(dev.brand)
            cur.execute(
                "INSERT INTO brands (name, slug) VALUES (%s, %s) ON CONFLICT (slug) DO NOTHING",
                (dev.brand, brand_slug),
            )
            cur.execute("SELECT id FROM brands WHERE slug = %s", (brand_slug,))
            brand_id = cur.fetchone()["id"]

            cur.execute(
                """
                INSERT INTO devices (brand_id, name, codename, aliases, marketing_names, is_active)
                VALUES (%s, %s, %s, %s::jsonb, %s::jsonb, true)
                ON CONFLICT (codename) DO UPDATE SET
                    aliases = EXCLUDED.aliases,
                    marketing_names = EXCLUDED.marketing_names
                RETURNING id
                """,
                (
                    brand_id,
                    dev.name,
                    dev.codename,
                    json.dumps(dev.aliases),
                    json.dumps(dev.marketing_names),
                ),
            )
            device_id = cur.fetchone()["id"]

            for src in dev.sources:
                url_str = str(src.url)
                cur.execute(
                    """
                    INSERT INTO sources (type, name, url, external_id, reliability_score, discovery_method, is_active)
                    VALUES (%s, %s, %s, %s, %s, 'manual', true)
                    ON CONFLICT (url) DO NOTHING
                    """,
                    (src.type, src.name, url_str, src.external_id, src.reliability_score),
                )
                cur.execute("SELECT id FROM sources WHERE url = %s", (url_str,))
                src_row = cur.fetchone()
                if src_row:
                    cur.execute(
                        "INSERT INTO source_devices (source_id, device_id) VALUES (%s, %s) ON CONFLICT DO NOTHING",
                        (src_row["id"], device_id),
                    )
            synced += 1
    return synced


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--validate-only", action="store_true")
    args = parser.parse_args()
    cat = load_and_validate_catalog()
    print(f"Validated {len(cat.devices)} devices in {DEFAULT_DEVICES_YML}")
