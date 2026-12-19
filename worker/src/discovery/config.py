from dataclasses import dataclass


@dataclass(frozen=True)
class DiscoveryConfig:
    min_discovery_score: int = 55
    validation_post_window: int = 30
    recency_days: int = 90
    reject_cooldown_days: int = 60
    dead_backoff_max_days: int = 7
    max_devices_per_run: int = 5
    device_search_cooldown_days: int = 7
    max_candidates_per_run: int = 20
    max_chatty_ratio: float = 0.70
    discovered_source_reliability: int = 60


DEFAULT_DISCOVERY_CONFIG = DiscoveryConfig()

ALLOWLISTED_DOWNLOAD_HOSTS = (
    "sourceforge.net",
    "github.com",
    "pixeldrain.com",
    "drive.google.com",
    "mediafire.com",
    "androidfilehost.com",
    "mega.nz",
    "download.lineageos.org",
    "crdroid.net",
    "evolution-x.org",
    "pixelos.net",
    "grapheneos.org",
    "gitlab.com",
)

SPAM_KEYWORDS = (
    "airdrop",
    "crypto signal",
    "forex",
    "casino",
    "betting",
    "18+",
    "onlyfans",
    "escort",
)
