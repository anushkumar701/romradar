import json
import math
import os
from dotenv import load_dotenv

from src.db import get_conn
from src.queue.config import DEFAULT_QUEUE_CONFIG, NON_TELEGRAM_KINDS, QueueConfig


def compute_priority(
    tier_weight: int,
    never_searched: bool,
    waiting_hours: float,
) -> int:
    """
    Priority = tier weight + never-searched bonus + aging bonus (+1 per 6h waiting, capped at +40).
    """
    bonus = 30 if never_searched else 0
    aging = min(40, max(0, int(waiting_hours // 6)))
    return int(tier_weight) + bonus + aging


def reclaim_expired_leases(
    conn,
    max_attempts: int = DEFAULT_QUEUE_CONFIG.max_attempts,
    defer_days: int = DEFAULT_QUEUE_CONFIG.defer_days,
) -> int:
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE work_items
            SET attempts = attempts + 1,
                state = CASE WHEN attempts + 1 >= %s THEN 'deferred' ELSE 'pending' END,
                next_run_at = CASE WHEN attempts + 1 >= %s THEN NOW() + (%s * INTERVAL '1 day') ELSE next_run_at END,
                last_error = CASE WHEN attempts + 1 >= %s THEN 'Lease expired repeatedly (worker killed/timed out)' ELSE last_error END,
                claimed_by = NULL,
                lease_expires_at = NULL,
                updated_at = NOW()
            WHERE state = 'running' AND lease_expires_at < NOW()
            """,
            (max_attempts, max_attempts, defer_days, max_attempts),
        )
        return cur.rowcount


def _enqueue(conn, kind: str, target_type: str, target_id: int, priority: int) -> bool:
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO work_items (kind, target_type, target_id, priority, state, next_run_at)
            VALUES (%s, %s, %s, %s, 'pending', NOW())
            ON CONFLICT (kind, target_type, target_id)
            WHERE state IN ('pending', 'running', 'failed')
            DO NOTHING
            """,
            (kind, target_type, target_id, priority),
        )
        return cur.rowcount > 0


def plan_work_items(conn, config: QueueConfig = DEFAULT_QUEUE_CONFIG) -> dict:
    """
    Cheap planner: reclaims expired leases and enqueues all due work items idempotently.
    """
    reclaimed = reclaim_expired_leases(conn)
    enqueued: dict[str, int] = {}

    with conn.cursor() as cur:
        # 1. Devices due for Telegram search (never, >30d, or >7d if 0 active TG sources)
        cur.execute(
            """
            SELECT d.id,
                   d.last_discovery_at,
                   COUNT(DISTINCT s.id) FILTER (
                       WHERE s.is_active AND s.type IN ('telegram_channel', 'telegram_group')
                   ) AS active_tg,
                   EXTRACT(EPOCH FROM (NOW() - COALESCE(d.last_discovery_at, d.created_at))) / 3600.0 AS wait_hours
            FROM devices d
            LEFT JOIN source_devices sd ON sd.device_id = d.id
            LEFT JOIN sources s ON s.id = sd.source_id
            WHERE d.is_active = true
            GROUP BY d.id
            HAVING d.last_discovery_at IS NULL
                OR d.last_discovery_at < NOW() - INTERVAL '30 days'
                OR (
                    COUNT(DISTINCT s.id) FILTER (WHERE s.is_active AND s.type IN ('telegram_channel', 'telegram_group')) = 0
                    AND d.last_discovery_at < NOW() - INTERVAL '7 days'
                )
            """
        )
        for row in cur.fetchall():
            tier_weight = 40 if row["active_tg"] == 0 else 20
            prio = compute_priority(tier_weight, row["last_discovery_at"] is None, float(row["wait_hours"] or 0))
            if _enqueue(conn, "tg_device_search", "device", row["id"], prio):
                enqueued["tg_device_search"] = enqueued.get("tg_device_search", 0) + 1

        # 2. Active sources due for collection (skip paused/dead until next_retry_at)
        cur.execute(
            """
            SELECT id, type, last_checked_at,
                   EXTRACT(EPOCH FROM (NOW() - COALESCE(last_checked_at, created_at))) / 3600.0 AS wait_hours
            FROM sources
            WHERE is_active = true
              AND (next_retry_at IS NULL OR next_retry_at <= NOW())
              AND (last_checked_at IS NULL OR last_checked_at < NOW() - INTERVAL '30 minutes')
            """
        )
        for row in cur.fetchall():
            kind = "tg_group_collect" if row["type"] in ("telegram_channel", "telegram_group") else "ota_collect"
            prio = compute_priority(50 if kind == "ota_collect" else 45, row["last_checked_at"] is None, float(row["wait_hours"] or 0))
            if _enqueue(conn, kind, "source", row["id"], prio):
                enqueued[kind] = enqueued.get(kind, 0) + 1

        # 3. Links due for re-check (oldest 40)
        cur.execute(
            """
            SELECT id,
                   EXTRACT(EPOCH FROM (NOW() - COALESCE(link_checked_at, created_at))) / 3600.0 AS wait_hours
            FROM releases
            WHERE download_url IS NOT NULL
              AND verification_status IN ('auto_published', 'verified', 'hidden_dead')
              AND (link_checked_at IS NULL OR link_checked_at < NOW() - INTERVAL '12 hours')
            ORDER BY link_checked_at ASC NULLS FIRST, id ASC
            LIMIT 40
            """
        )
        for row in cur.fetchall():
            prio = compute_priority(25, False, float(row["wait_hours"] or 0))
            if _enqueue(conn, "link_check", "release", row["id"], prio):
                enqueued["link_check"] = enqueued.get("link_check", 0) + 1

        # 4. Screenshots due for re-resolution (> 14 days)
        cur.execute(
            """
            SELECT id,
                   EXTRACT(EPOCH FROM (NOW() - COALESCE(screenshots_resolved_at, created_at))) / 3600.0 AS wait_hours
            FROM releases
            WHERE screenshot_source_url IS NOT NULL
              AND (screenshots_resolved_at IS NULL OR screenshots_resolved_at < NOW() - INTERVAL '14 days')
            ORDER BY screenshots_resolved_at ASC NULLS FIRST, id ASC
            LIMIT 20
            """
        )
        for row in cur.fetchall():
            prio = compute_priority(20, False, float(row["wait_hours"] or 0))
            if _enqueue(conn, "screenshot_resolve", "release", row["id"], prio):
                enqueued["screenshot_resolve"] = enqueued.get("screenshot_resolve", 0) + 1

        # 5. Weekly catalog sync task
        cur.execute(
            """
            SELECT 1 FROM work_items
            WHERE kind = 'catalog_sync' AND state = 'done' AND updated_at > NOW() - INTERVAL '7 days'
            LIMIT 1
            """
        )
        if not cur.fetchone():
            if _enqueue(conn, "catalog_sync", "system", 1, 30):
                enqueued["catalog_sync"] = 1

        # 6. Nightly cleanup task (idempotent 1/day)
        cur.execute(
            """
            SELECT 1 FROM work_items
            WHERE kind = 'cleanup' AND state = 'done' AND updated_at > NOW() - INTERVAL '18 hours'
            LIMIT 1
            """
        )
        if not cur.fetchone():
            if _enqueue(conn, "cleanup", "system", 1, 15):
                enqueued["cleanup"] = 1

        # 7. Weekly website & Telegram enrichment tasks (rotated)
        cur.execute(
            """
            SELECT id
            FROM rom_projects
            WHERE website_url IS NOT NULL AND website_url LIKE 'https://%'
              AND status != 'candidate'
              AND NOT EXISTS (
                SELECT 1 FROM work_items wi
                WHERE wi.kind = 'enrich_website' AND wi.target_type = 'rom_project'
                  AND wi.target_id = rom_projects.id
                  AND wi.state = 'done' AND wi.updated_at > NOW() - INTERVAL '7 days'
              )
            ORDER BY id ASC
            LIMIT 10
            """
        )
        for row in cur.fetchall():
            if _enqueue(conn, "enrich_website", "rom_project", row["id"], 25):
                enqueued["enrich_website"] = enqueued.get("enrich_website", 0) + 1

        cur.execute(
            """
            SELECT id
            FROM sources
            WHERE is_active = true AND type IN ('telegram_channel', 'telegram_group')
              AND NOT EXISTS (
                SELECT 1 FROM work_items wi
                WHERE wi.kind = 'enrich_telegram' AND wi.target_type = 'source'
                  AND wi.target_id = sources.id
                  AND wi.state = 'done' AND wi.updated_at > NOW() - INTERVAL '7 days'
              )
            ORDER BY id ASC
            LIMIT 10
            """
        )
        for row in cur.fetchall():
            if _enqueue(conn, "enrich_telegram", "source", row["id"], 20):
                enqueued["enrich_telegram"] = enqueued.get("enrich_telegram", 0) + 1

        # Count pending non-Telegram tasks for dynamic GitHub Actions matrix sharding
        cur.execute(
            """
            SELECT COUNT(*) AS cnt
            FROM work_items
            WHERE state IN ('pending', 'failed')
              AND next_run_at <= NOW()
              AND kind = ANY(%s)
            """,
            (list(NON_TELEGRAM_KINDS),),
        )
        pending_non_tg = int(cur.fetchone()["cnt"])

    conn.commit()
    shard_count = 0 if pending_non_tg == 0 else min(
        config.max_shards,
        max(1, math.ceil(pending_non_tg / config.tasks_per_shard)),
    )
    return {
        "reclaimed": reclaimed,
        "enqueued": enqueued,
        "pending_non_tg": pending_non_tg,
        "shard_count": shard_count,
        "matrix": list(range(shard_count)),
    }


def main():
    for p in [".env", ".env.local", "web/.env.local", "worker/.env"]:
        if os.path.exists(p):
            load_dotenv(p)
    with get_conn() as conn:
        summary = plan_work_items(conn)
    print(json.dumps(summary))
    gh_out = os.environ.get("GITHUB_OUTPUT")
    if gh_out:
        with open(gh_out, "a", encoding="utf-8") as f:
            f.write(f"pending_non_tg={summary['pending_non_tg']}\n")
            f.write(f"shard_count={summary['shard_count']}\n")
            f.write(f"matrix={json.dumps(summary['matrix'])}\n")


if __name__ == "__main__":
    main()
