from dataclasses import dataclass, field
from datetime import datetime


@dataclass
class CollectedPost:
    source_id: int
    external_post_id: str
    post_url: str
    raw_text: str
    fetched_at: datetime | None = None
    edited_at: datetime | None = None
    media_urls: list[str] = field(default_factory=list)
    extra: dict = field(default_factory=dict)
