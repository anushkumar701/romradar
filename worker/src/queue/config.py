from dataclasses import dataclass


@dataclass(frozen=True)
class QueueConfig:
    nightly_tg_budget_sec: int = 4 * 3600
    shard_budget_sec: int = 18 * 60
    daytime_budget_sec: int = 10 * 60
    lease_seconds: int = 15 * 60
    min_tg_search_delay_sec: float = 3.0
    daily_tg_search_cap: int = 40
    tasks_per_shard: int = 25
    max_shards: int = 6
    max_attempts: int = 5
    defer_days: int = 30
    done_retention_days: int = 7
    quota_collection: float = 0.50
    quota_discovery: float = 0.30
    quota_maintenance: float = 0.20


DEFAULT_QUEUE_CONFIG = QueueConfig()

COLLECTION_KINDS = ("ota_collect", "tg_group_collect")
DISCOVERY_KINDS = ("tg_device_search", "tg_group_validate")
MAINTENANCE_KINDS = ("link_check", "screenshot_resolve", "catalog_sync", "cleanup", "enrich_website", "enrich_telegram")
TELEGRAM_KINDS = ("tg_device_search", "tg_group_validate", "tg_group_collect", "enrich_telegram")
NON_TELEGRAM_KINDS = ("ota_collect", "link_check", "screenshot_resolve", "catalog_sync", "cleanup", "enrich_website")

DEFAULT_P90_SECONDS = {
    "ota_collect": 8.0,
    "tg_group_collect": 18.0,
    "tg_device_search": 20.0,
    "tg_group_validate": 10.0,
    "link_check": 5.0,
    "screenshot_resolve": 8.0,
    "catalog_sync": 5.0,
    "cleanup": 5.0,
    "enrich_website": 6.0,
    "enrich_telegram": 6.0,
}
