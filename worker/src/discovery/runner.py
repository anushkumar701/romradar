import logging
from telethon import TelegramClient
from telethon.sessions import StringSession

from src.config import settings
from src.discovery.config import DEFAULT_DISCOVERY_CONFIG
from src.discovery.finders import (
    find_candidates_from_official_websites,
    find_candidates_via_telethon_search,
)
from src.discovery.validator import fetch_public_channel_preview, score_channel_for_device

logger = logging.getLogger(__name__)


def select_devices_for_discovery(conn, max_devices: int = 5) -> list[dict]:
    """Select up to max_devices active devices not searched in the last 7 days, prioritizing 0-release devices."""
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT d.*,
                   COUNT(DISTINCT r.id) FILTER (WHERE r.verification_status IN ('auto_published', 'verified')) AS rel_cnt
            FROM devices d
            LEFT JOIN device_roms dr ON dr.device_id = d.id
            LEFT JOIN releases r ON r.device_rom_id = dr.id
            WHERE d.is_active = true
              AND (d.last_discovery_at IS NULL OR d.last_discovery_at < NOW() - INTERVAL '7 days')
            GROUP BY d.id
            ORDER BY rel_cnt ASC, d.last_discovery_at ASC NULLS FIRST, d.id ASC
            LIMIT %s
            """,
            (max_devices,),
        )
        return cur.fetchall()


def register_discovery_result(conn, candidate: dict, result) -> None:
    """Persist validated/rejected/dead channel state into sources and source_devices."""
    url = candidate["url"]
    handle = candidate["handle"]
    dev_id = candidate["device_id"]
    with conn.cursor() as cur:
        if result.passed:
            cur.execute(
                """
                INSERT INTO sources (
                    type, name, url, external_id, reliability_score, discovery_method,
                    is_active, discovered_for_device_id, discovery_score, validated_at, validation_state
                )
                VALUES ('telegram_channel', %s, %s, %s, %s, 'auto_discovered', true, %s, %s, NOW(), 'active')
                ON CONFLICT (url) DO UPDATE SET
                    is_active = true,
                    validation_state = 'active',
                    discovery_score = EXCLUDED.discovery_score,
                    validated_at = NOW(),
                    discovered_for_device_id = COALESCE(sources.discovered_for_device_id, EXCLUDED.discovered_for_device_id)
                RETURNING id
                """,
                (
                    f"Telegram {handle}",
                    url,
                    handle,
                    DEFAULT_DISCOVERY_CONFIG.discovered_source_reliability,
                    dev_id,
                    result.score,
                ),
            )
            src_id = cur.fetchone()["id"]
            cur.execute(
                """
                INSERT INTO source_devices (source_id, device_id)
                VALUES (%s, %s)
                ON CONFLICT DO NOTHING
                """,
                (src_id, dev_id),
            )
        elif result.state == "dead":
            cur.execute(
                """
                INSERT INTO sources (
                    type, name, url, external_id, reliability_score, discovery_method,
                    is_active, discovered_for_device_id, discovery_score, validated_at, validation_state,
                    consecutive_failures, next_retry_at
                )
                VALUES ('telegram_channel', %s, %s, %s, 50, 'auto_discovered', false, %s, %s, NOW(), 'dead', 1, NOW() + INTERVAL '1 day')
                ON CONFLICT (url) DO UPDATE SET
                    validation_state = 'dead',
                    validated_at = NOW(),
                    consecutive_failures = sources.consecutive_failures + 1,
                    next_retry_at = NOW() + (LEAST(POWER(2, sources.consecutive_failures), 7) * INTERVAL '1 day')
                """,
                (f"Telegram {handle}", url, handle, dev_id, result.score),
            )
        else:
            cur.execute(
                """
                INSERT INTO sources (
                    type, name, url, external_id, reliability_score, discovery_method,
                    is_active, discovered_for_device_id, discovery_score, validated_at, validation_state, rejected_until
                )
                VALUES ('telegram_channel', %s, %s, %s, 50, 'auto_discovered', false, %s, %s, NOW(), 'rejected', NOW() + INTERVAL '60 days')
                ON CONFLICT (url) DO UPDATE SET
                    validation_state = 'rejected',
                    discovery_score = EXCLUDED.discovery_score,
                    validated_at = NOW(),
                    rejected_until = NOW() + INTERVAL '60 days'
                """,
                (f"Telegram {handle}", url, handle, dev_id, result.score),
            )


async def run_device_discovery_slot(
    conn,
    all_devices: list[dict],
    rom_catalog: list[dict],
    target_codenames: list[str] | None = None,
    dry_run: bool = False,
) -> list[dict]:
    """
    Rotated discovery slot: finds and validates public Telegram channels for up to 5 devices
    without joining any channel.
    """
    if target_codenames:
        targets = [d for d in all_devices if d["codename"].lower() in {c.lower() for c in target_codenames}]
    else:
        targets = select_devices_for_discovery(conn, max_devices=DEFAULT_DISCOVERY_CONFIG.max_devices_per_run)

    if not targets:
        return []

    candidates: list[dict] = []
    if settings.telegram_api_id and settings.telegram_api_hash and settings.telegram_session_string:
        client = TelegramClient(
            StringSession(settings.telegram_session_string),
            settings.telegram_api_id,
            settings.telegram_api_hash,
        )
        try:
            await client.connect()
            if await client.is_user_authorized():
                candidates.extend(await find_candidates_via_telethon_search(client, targets, max_devices=len(targets)))
        except Exception as e:
            logger.warning("Telethon discovery search skipped: %s", e)
        finally:
            await client.disconnect()

    candidates.extend(await find_candidates_from_official_websites(targets, max_devices=len(targets)))

    # Deduplicate candidates and skip recently rejected URLs
    with conn.cursor() as cur:
        cur.execute(
            "SELECT url FROM sources WHERE (validation_state = 'rejected' AND rejected_until > NOW()) OR is_active = true"
        )
        skip_urls = {r["url"] for r in cur.fetchall()}

    dev_by_id = {d["id"]: d for d in all_devices}
    results: list[dict] = []
    seen_urls: set[str] = set()

    for cand in candidates:
        if cand["url"] in seen_urls or cand["url"] in skip_urls:
            continue
        seen_urls.add(cand["url"])
        if len(results) >= DEFAULT_DISCOVERY_CONFIG.max_candidates_per_run:
            break

        dev = dev_by_id.get(cand["device_id"])
        if not dev:
            continue

        meta, posts = await fetch_public_channel_preview(cand["handle"], limit=30)
        res = score_channel_for_device(meta, posts, dev, all_devices, rom_catalog)
        results.append({**cand, "codename": dev["codename"], "result": res})
        if not dry_run:
            register_discovery_result(conn, cand, res)

    if not dry_run:
        with conn.cursor() as cur:
            for d in targets:
                cur.execute("UPDATE devices SET last_discovery_at = NOW() WHERE id = %s", (d["id"],))
        conn.commit()

    return results
