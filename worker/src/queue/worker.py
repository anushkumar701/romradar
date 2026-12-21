import argparse
import asyncio
import json
import logging
import os
import random
import time
import uuid
from dotenv import load_dotenv

from src.db import (
    fetch_all_devices,
    fetch_rom_catalog,
    get_conn,
    log_automation,
    mark_source_checked,
    record_source_failure,
    run_cleanup_job,
)
from src.pipeline.verifier import verify_download_url
from src.collectors.screenshots import resolve_screenshot_url
from src.queue.config import (
    COLLECTION_KINDS,
    DEFAULT_P90_SECONDS,
    DEFAULT_QUEUE_CONFIG,
    DISCOVERY_KINDS,
    MAINTENANCE_KINDS,
    NON_TELEGRAM_KINDS,
    QueueConfig,
    TELEGRAM_KINDS,
)
from src.queue.planner import reclaim_expired_leases

logger = logging.getLogger(__name__)


def allocate_quota_slots(
    total_slots: int,
    available_by_bucket: dict[str, int],
    quotas: dict[str, float] | None = None,
) -> dict[str, int]:
    """
    Allocate run slots by quota (default 50% collection, 30% discovery, 20% maintenance),
    flowing unused share from empty buckets to buckets that still have pending work.
    """
    quotas = quotas or {
        "collection": DEFAULT_QUEUE_CONFIG.quota_collection,
        "discovery": DEFAULT_QUEUE_CONFIG.quota_discovery,
        "maintenance": DEFAULT_QUEUE_CONFIG.quota_maintenance,
    }
    alloc = {k: 0 for k in quotas}
    remaining = max(0, total_slots)

    # First pass: target shares capped by availability
    for k, ratio in quotas.items():
        want = int(total_slots * ratio)
        give = min(want, available_by_bucket.get(k, 0), remaining)
        alloc[k] = give
        remaining -= give

    # Second pass: flow unused share to buckets with remaining availability
    while remaining > 0:
        progressed = False
        for k in quotas:
            avail = available_by_bucket.get(k, 0) - alloc[k]
            if avail > 0 and remaining > 0:
                alloc[k] += 1
                remaining -= 1
                progressed = True
        if not progressed:
            break

    return alloc


def get_kind_p90_seconds(conn, kind: str) -> float:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT PERCENTILE_CONT(0.9) WITHIN GROUP (ORDER BY duration_ms) / 1000.0 AS p90
            FROM (
                SELECT duration_ms FROM work_items
                WHERE kind = %s AND state = 'done' AND duration_ms IS NOT NULL
                ORDER BY updated_at DESC LIMIT 50
            ) sub
            """,
            (kind,),
        )
        row = cur.fetchone()
        if row and row["p90"] is not None:
            return max(1.0, float(row["p90"]))
    return DEFAULT_P90_SECONDS.get(kind, 10.0)


def claim_next_task(
    conn,
    worker_id: str,
    allowed_kinds: tuple[str, ...] | list[str],
    lease_seconds: int = DEFAULT_QUEUE_CONFIG.lease_seconds,
) -> dict | None:
    reclaim_expired_leases(conn)
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, kind, target_type, target_id, priority, attempts
            FROM work_items
            WHERE state IN ('pending', 'failed')
              AND next_run_at <= NOW()
              AND kind = ANY(%s)
            ORDER BY priority DESC, next_run_at ASC, id ASC
            FOR UPDATE SKIP LOCKED
            LIMIT 1
            """,
            (list(allowed_kinds),),
        )
        row = cur.fetchone()
        if not row:
            return None
        cur.execute(
            """
            UPDATE work_items
            SET state = 'running',
                claimed_by = %s,
                lease_expires_at = NOW() + (%s * INTERVAL '1 second'),
                updated_at = NOW()
            WHERE id = %s
            """,
            (worker_id, lease_seconds, row["id"]),
        )
        return row


def complete_task(conn, item_id: int, result: dict, duration_ms: int) -> None:
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE work_items
            SET state = 'done',
                claimed_by = NULL,
                lease_expires_at = NULL,
                duration_ms = %s,
                last_result = %s,
                last_error = NULL,
                updated_at = NOW()
            WHERE id = %s
            """,
            (duration_ms, json.dumps(result), item_id),
        )


def fail_task(
    conn,
    item_id: int,
    error_msg: str,
    attempts: int,
    flood_wait_seconds: int | None = None,
    config: QueueConfig = DEFAULT_QUEUE_CONFIG,
) -> str:
    new_attempts = attempts + 1
    with conn.cursor() as cur:
        if flood_wait_seconds is not None:
            jitter = random.randint(5, 30)
            delay_sec = int(flood_wait_seconds) + jitter
            cur.execute(
                """
                UPDATE work_items
                SET state = 'pending',
                    claimed_by = NULL,
                    lease_expires_at = NULL,
                    next_run_at = NOW() + (%s * INTERVAL '1 second'),
                    last_error = %s,
                    updated_at = NOW()
                WHERE id = %s
                """,
                (delay_sec, error_msg[:500], item_id),
            )
            return "deferred_floodwait"

        if new_attempts >= config.max_attempts:
            cur.execute(
                """
                UPDATE work_items
                SET state = 'deferred',
                    attempts = %s,
                    claimed_by = NULL,
                    lease_expires_at = NULL,
                    next_run_at = NOW() + (%s * INTERVAL '1 day'),
                    last_error = %s,
                    updated_at = NOW()
                WHERE id = %s
                """,
                (new_attempts, config.defer_days, error_msg[:500], item_id),
            )
            return "deferred"

        backoff_minutes = 2 ** new_attempts
        cur.execute(
            """
            UPDATE work_items
            SET state = 'failed',
                attempts = %s,
                claimed_by = NULL,
                lease_expires_at = NULL,
                next_run_at = NOW() + (%s * INTERVAL '1 minute'),
                last_error = %s,
                updated_at = NOW()
            WHERE id = %s
            """,
            (new_attempts, backoff_minutes, error_msg[:500], item_id),
        )
        return "failed"


def release_unfinished_leases(conn, worker_id: str) -> int:
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE work_items
            SET state = 'pending',
                claimed_by = NULL,
                lease_expires_at = NULL,
                updated_at = NOW()
            WHERE state = 'running' AND claimed_by = %s
            """,
            (worker_id,),
        )
        return cur.rowcount


def cleanup_done_work_items(conn, retention_days: int = DEFAULT_QUEUE_CONFIG.done_retention_days) -> int:
    with conn.cursor() as cur:
        cur.execute(
            "DELETE FROM work_items WHERE state = 'done' AND updated_at < NOW() - (%s * INTERVAL '1 day')",
            (retention_days,),
        )
        return cur.rowcount


async def execute_task(conn, task: dict, devices: list[dict], rom_catalog: list[dict], tg_client=None) -> dict:
    kind = task["kind"]
    tid = task["target_id"]

    if kind == "link_check":
        with conn.cursor() as cur:
            cur.execute("SELECT id, device_rom_id, download_url, dead_strikes, verification_status FROM releases WHERE id = %s", (tid,))
            row = cur.fetchone()
        if not row or not row["download_url"]:
            return {"skipped": "missing"}
        ok, note = await verify_download_url(row["download_url"])
        strikes = 0 if ok else int(row["dead_strikes"] or 0) + 1
        lstatus = "ok" if ok else ("dead" if strikes >= 2 else "warning")
        vstatus = "hidden_dead" if (not ok and strikes >= 2) else ("auto_published" if ok and row["verification_status"] == "hidden_dead" else row["verification_status"])
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE releases SET link_checked_at = NOW(), link_status = %s, dead_strikes = %s, verification_status = %s WHERE id = %s",
                (lstatus, strikes, vstatus, tid),
            )
        return {"ok": ok, "note": note}

    if kind == "screenshot_resolve":
        with conn.cursor() as cur:
            cur.execute("SELECT id, screenshot_source_url, screenshot_fail_count FROM releases WHERE id = %s", (tid,))
            row = cur.fetchone()
        if not row or not row["screenshot_source_url"]:
            return {"skipped": "no_source"}
        imgs = await resolve_screenshot_url(row["screenshot_source_url"])
        with conn.cursor() as cur:
            if imgs:
                cur.execute(
                    "UPDATE releases SET screenshots = %s, screenshots_resolved_at = NOW(), screenshot_fail_count = 0 WHERE id = %s",
                    (json.dumps(imgs), tid),
                )
            else:
                fails = int(row["screenshot_fail_count"] or 0) + 1
                cur.execute(
                    "UPDATE releases SET screenshots_resolved_at = NOW(), screenshot_fail_count = %s WHERE id = %s",
                    (fails, tid),
                )
        return {"resolved": len(imgs)}

    if kind == "catalog_sync":
        from src.queue.catalog_sync import sync_official_catalog
        return await sync_official_catalog(conn)

    if kind == "cleanup":
        stats = run_cleanup_job(conn)
        stats["work_items_done"] = cleanup_done_work_items(conn)
        return stats

    if kind == "tg_device_search":
        from src.discovery.runner import run_device_discovery_slot
        dev = next((d for d in devices if d["id"] == tid), None)
        if not dev:
            return {"skipped": "device_not_found"}
        res = await run_device_discovery_slot(
            conn,
            devices,
            rom_catalog,
            target_codenames=[dev["codename"]],
            dry_run=False,
            tg_client=tg_client,
        )
        return {"candidates": len(res), "activated": sum(1 for r in res if r["result"].passed)}

    if kind in ("ota_collect", "tg_group_collect"):
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM sources WHERE id = %s", (tid,))
            src = cur.fetchone()
        if not src:
            return {"skipped": "source_not_found"}
        from src.collectors.ota import collect_ota_source
        from src.collectors.github_releases import collect_github_releases
        from src.collectors.rss_web import collect_rss_or_web
        posts = []
        if src["type"] == "ota_json":
            posts = await collect_ota_source(src)
        elif src["type"] == "github_repo":
            posts = await collect_github_releases(src)
        elif src["type"] in ("sourceforge", "xda", "website"):
            posts = await collect_rss_or_web(src)
        elif src["type"] in ("telegram_channel", "telegram_group"):
            from src.collectors.telegram_mtproto import (
                collect_telegram_public_preview,
                collect_telegram_source,
            )
            from src.db import fetch_known_post_ids
            if tg_client is not None:
                posts, _ = await collect_telegram_source(tg_client, src, fetch_known_post_ids(conn, tid))
            elif src["type"] == "telegram_channel":
                posts = await collect_telegram_public_preview(src)
        # Keep last_message_id unchanged here so full pipeline.runner ingests/extracts posts safely
        mark_source_checked(conn, tid, None)
        return {"collected": len(posts)}

    if kind == "enrich_website":
        from src.enrichment.website import enrich_website
        from src.enrichment.provenance import upsert_field_provenance
        with conn.cursor() as cur:
            cur.execute("SELECT id, website_url FROM rom_projects WHERE id = %s", (tid,))
            proj = cur.fetchone()
        if not proj or not proj["website_url"]:
            return {"skipped": "no_website_url"}
        res = await enrich_website(proj["website_url"])
        saved = 0
        for f in res.fields:
            upsert_field_provenance(
                conn,
                "rom_project",
                proj["id"],
                f.field,
                f.value,
                f.source_url,
                "official_website",
                f.confidence,
                f.evidence_hash,
            )
            saved += 1
        return {"status": res.status, "fields_saved": saved}

    if kind == "enrich_telegram":
        from src.enrichment.telegram import enrich_telegram_public
        from src.enrichment.provenance import upsert_field_provenance
        with conn.cursor() as cur:
            cur.execute("SELECT id, url, type FROM sources WHERE id = %s", (tid,))
            src = cur.fetchone()
        if not src or not src["url"]:
            return {"skipped": "no_source_url"}
        res = await enrich_telegram_public(src["url"])
        src_type = "community_group" if src["type"] == "telegram_group" else "official_telegram"
        saved = 0
        for f in res.fields:
            upsert_field_provenance(
                conn,
                "source",
                src["id"],
                f.field,
                f.value,
                f.source_url,
                src_type,
                f.confidence,
                f.evidence_hash,
            )
            saved += 1
        return {"status": res.status, "fields_saved": saved, "candidates": len(res.candidate_links)}

    return {"skipped": f"unhandled_{kind}"}


async def run_queue_worker(
    mode: str = "daytime",
    budget_seconds: int | None = None,
    config: QueueConfig = DEFAULT_QUEUE_CONFIG,
) -> dict:
    worker_id = f"{mode}-{uuid.uuid4().hex[:8]}"
    if budget_seconds is None:
        if mode == "nightly_tg":
            budget_seconds = config.nightly_tg_budget_sec
        elif mode == "shard":
            budget_seconds = config.shard_budget_sec
        else:
            budget_seconds = config.daytime_budget_sec

    allowed_kinds = list(
        TELEGRAM_KINDS if mode == "nightly_tg"
        else MAINTENANCE_KINDS if mode == "maintenance"
        else NON_TELEGRAM_KINDS
    )

    deadline = time.monotonic() + budget_seconds
    processed = 0
    tg_searches_done = 0

    with get_conn() as conn:
        devices = fetch_all_devices(conn)
        rom_catalog = fetch_rom_catalog(conn)

    tg_client = None
    if mode == "nightly_tg":
        from src.config import settings
        if settings.telegram_api_id and settings.telegram_api_hash and settings.telegram_session_string:
            from telethon import TelegramClient
            from telethon.sessions import StringSession
            tg_client = TelegramClient(
                StringSession(settings.telegram_session_string.strip()),
                settings.telegram_api_id,
                settings.telegram_api_hash.strip(),
            )
            await tg_client.connect()
            if not await tg_client.is_user_authorized():
                await tg_client.disconnect()
                tg_client = None

    try:
        while time.monotonic() < deadline:
            active_kinds = [
                k for k in allowed_kinds
                if not (k == "tg_device_search" and tg_searches_done >= config.daily_tg_search_cap)
            ]
            if not active_kinds:
                break

            with get_conn() as conn:
                task = claim_next_task(conn, worker_id, active_kinds, lease_seconds=config.lease_seconds)
                conn.commit()
            if not task:
                break

            with get_conn() as conn:
                p90 = get_kind_p90_seconds(conn, task["kind"])
            if (deadline - time.monotonic()) < p90 and processed > 0:
                with get_conn() as conn:
                    release_unfinished_leases(conn, worker_id)
                    conn.commit()
                break

            t0 = time.monotonic()
            try:
                with get_conn() as conn:
                    res = await execute_task(conn, task, devices, rom_catalog, tg_client=tg_client)
                    dur_ms = int((time.monotonic() - t0) * 1000)
                    complete_task(conn, task["id"], res, dur_ms)
                    conn.commit()
                processed += 1
                if task["kind"] == "tg_device_search":
                    tg_searches_done += 1
                    await asyncio.sleep(config.min_tg_search_delay_sec)
            except Exception as e:
                err_str = str(e)
                fw = getattr(e, "seconds", None)
                with get_conn() as conn:
                    fail_task(conn, task["id"], err_str, task["attempts"], flood_wait_seconds=fw)
                    conn.commit()
                if fw is not None:
                    logger.warning("FloodWaitError (%ss): stopping Telegram slot for this run", fw)
                    break
    finally:
        if tg_client is not None:
            await tg_client.disconnect()

    with get_conn() as conn:
        release_unfinished_leases(conn, worker_id)
        log_automation(conn, worker_id, "heartbeat", f"Queue worker {mode} completed {processed} tasks")
        conn.commit()

    return {"worker_id": worker_id, "mode": mode, "processed": processed, "tg_searches_done": tg_searches_done}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", default="daytime", choices=["daytime", "nightly_tg", "shard", "maintenance"])
    parser.add_argument("--budget", type=int, default=None)
    args = parser.parse_args()
    for p in [".env", ".env.local", "web/.env.local", "worker/.env"]:
        if os.path.exists(p):
            load_dotenv(p)
    summary = asyncio.run(run_queue_worker(mode=args.mode, budget_seconds=args.budget))
    print(json.dumps(summary))


if __name__ == "__main__":
    main()
