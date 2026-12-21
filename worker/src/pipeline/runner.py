import asyncio
import json
import logging
import time
import uuid

from src.ai.extractor import ExtractedRelease, extract_release_info
from src.ai.prefilter import should_process_post
from src.collectors.github_releases import collect_github_releases
from src.collectors.ota import collect_ota_source
from src.collectors.rss_web import collect_rss_or_web
from src.collectors.screenshots import resolve_screenshot_url, resolve_screenshots_from_text
from src.collectors.telegram_mtproto import fetch_linked_screenshots, run_telegram_batch
from src.config import settings
from src.db import (
    cleanup_stale_candidates,
    ensure_brand_and_device,
    ensure_device_rom,
    fetch_active_sources,
    fetch_all_devices,
    fetch_known_post_ids,
    fetch_rom_catalog,
    get_conn,
    get_existing_releases_for_device_rom,
    get_source_post,
    log_automation,
    mark_source_checked,
    mark_source_post_deleted,
    record_source_failure,
    resolve_or_create_rom_project,
    run_cleanup_job,
    upsert_discovered_source,
)
from src.pipeline.deduplicator import compute_content_hash, is_duplicate_release
from src.pipeline.discovery import discover_candidate_sources
from src.pipeline.notifier import dispatch_notifications
from src.pipeline.verifier import calculate_confidence_and_status, verify_download_url
from src.pipeline.verify_codename import verify_codename

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

OFFICIAL_ROM_SCREENSHOTS: dict[str, list[str]] = {
    "crdroid": [
        "https://crdroid.net/img/hero-img.webp",
        "https://crdroid.net/img/features.webp",
        "https://crdroid.net/img/details-1.webp",
        "https://crdroid.net/img/details-2.webp",
    ],
    "evolution x": [
        "https://raw.githubusercontent.com/Evolution-X/www_gitres/refs/heads/main/screenshots/images/Home.webp",
        "https://raw.githubusercontent.com/Evolution-X/www_gitres/refs/heads/main/screenshots/images/Settings.webp",
        "https://raw.githubusercontent.com/Evolution-X/www_gitres/refs/heads/main/screenshots/images/About.webp",
        "https://raw.githubusercontent.com/Evolution-X/www_gitres/refs/heads/main/screenshots/images/Evolver.webp",
    ],
    "pixelos": [
        "https://pixelos.net/_next/static/media/Monetp-y.17m82_ebkcgd0.webp",
        "https://pixelos.net/_next/static/media/Monetp-w.09s2frg7m-lmr.webp",
        "https://pixelos.net/_next/static/media/Monetp-b.0rgbk8d_xvp0y.webp",
        "https://pixelos.net/_next/static/media/Monetp-t.0sgosfsy3cmf2.webp",
    ],
    "lineageos": [
        "https://lineageos.org/assets/img/peek_device.webp",
        "https://lineageos.org/assets/img/styles.webp",
        "https://lineageos.org/assets/img/security.webp",
        "https://lineageos.org/assets/img/longevity.webp",
    ],
    "derpfest": [
        "https://raw.githubusercontent.com/DerpFest-AOSP/DerpSite/master/dist/img/5190896052771427113.jpg",
        "https://raw.githubusercontent.com/DerpFest-AOSP/DerpSite/master/dist/img/5226475742240116555.jpg",
        "https://raw.githubusercontent.com/DerpFest-AOSP/DerpSite/master/dist/img/5226475742240116573.jpg",
        "https://raw.githubusercontent.com/DerpFest-AOSP/DerpSite/master/dist/img/5226475742240116575.jpg",
    ],
    "project infinity-x": [
        "https://cdn5.telesco.pe/file/LgxY8byYiJSfWZoszaQmjOzb_sDXSIBwb9SDgg-7Xga8e1ca1dXN5cirLo98e_0EDCvYieWF7Q8mhYDffE_0BMmgA8M68xQZ7ktMnljHgRexnZMdueONEN_xPDHJqXfQi_1zHUu3kWIlI_X_F09yHujRUTnaN5VFashK7DRKbDeMB3uLQUX2Yf79YCC3e-1CmV65RpzF0PCtrJ8SLzbvKQsQdCj-M69-2mUuv4UGmNiZ89GuGAOffeZSR0X0l8ow-B_umeBTAPaxuWAfBTCU1SkKfitJn8p13IueQD09Mm8JMJHu9A7HRH8RojKFKjYsEdrDQw5mSoECFajgh_Dh7A.jpg",
        "https://cdn5.telesco.pe/file/s9p1M6Oc8aNyH17HHOxMlwfGSKOnHwcA6Qm_pKmBne3AjDGpJCzDCcCCyA0Gt3pETPQvqe6igzBpHZYR-ZP1FsrsuvOk19JfNKPJ14xHZcGX0IhsGCn1PcoJhpusfUNBg12R_NWHxckrDnX9cL5Wwad2Zk9i2FhZmJMOMLXqpeHZG_Vuz84cyhABcpe-mL_o_OIio5xNIJBabA_pDOQcN5sOA63ch1_gJ_M-1GfFErkSmq-qW7UIIfFVBBeDqemWRhutDxh-aI1psZbfzrNMN2RNV_MyaO6iPUhAoQ2VOTWMMDLsLZliA__PoXsNTxh5Birt-b99Tm_r4JmpY2D8Xw.jpg",
        "https://cdn5.telesco.pe/file/vNgJinlpP0553b3gNCohcHfj0ve8yCLsWjkZWLQvDJ8cpc9NpwOkZc4ncVT3tWG_kt21v3SLtF_GU1nKGYJTChfUqZ1Z_ix-8Nk60p5MnEHhhN5VG9yiO9lH4BrUK_jNH2XDKG2bwY_7lF18VO0TDfn8fwpVlyyvNnY1lNXcy5NMKfJTWIziMLoPqvtXeEL4cpAQIqeTuOXBty1uPM9a9SGMeU8iW4WifHhFqI4L8A-AC5R-KXi-JxBu1C7XfcEVNE2pp04_YuXWyDcysdJjyvtRvUS5ewqJK4cZfKNwtFRr9_mfasOhav1vEtbGEOiBJQCyAoz4SLwsE-Z1CusJbw.jpg",
        "https://cdn5.telesco.pe/file/l7IpRGP8G8kpIF_3j2YX71KiQyDuAEqhZH1VTWaMHUjB_vdLLb-Tmdqn9XE-ddZREw83CDtIuqVWavF45yXgCIKMZhQT9pXFKkmTpZDrlWXL5RMwedjratwcoN7k6XFVZQYUtSDuNXcJ1DjurpMfPWHyJk9t_qSqMWXpLLJ8LcKaeGZG6INQhHjsMhbhiXt0syY3RZaYSqWwHfiVdRIYBUhj0L_O9JpqA3L9rVgy2NylJ8K8Rb-kJFedoqpQZlUTcAjeYW86K30nR1vp4cqxx4sLguZU-QknI8Y10mKFyNgjzWYTtsUZsdmn1V783Q6ABa2D33AviFZeplfoBLpxeg.jpg",
    ],
    "alphadroid": [
        "https://raw.githubusercontent.com/alphadroid-project/alphadroid-project.github.io/main/images/Screenshot_20250912-105002_AlphaDroid%20Launcher.png",
        "https://raw.githubusercontent.com/alphadroid-project/alphadroid-project.github.io/main/images/Screenshot_20250912-105004_System%20UI.png",
        "https://raw.githubusercontent.com/alphadroid-project/alphadroid-project.github.io/main/images/Screenshot_20250912-105052_Settings.png",
        "https://raw.githubusercontent.com/alphadroid-project/alphadroid-project.github.io/main/images/Screenshot_20250912-105101_Settings.png",
    ],
    "project blaze": [
        "https://raw.githubusercontent.com/ProjectBlaze/ReactJS_Blaze_Website/master/public/images/Screenshots/home.png",
        "https://raw.githubusercontent.com/ProjectBlaze/ReactJS_Blaze_Website/master/public/images/Screenshots/Settings.png",
        "https://raw.githubusercontent.com/ProjectBlaze/ReactJS_Blaze_Website/master/public/images/Screenshots/about.png",
        "https://raw.githubusercontent.com/ProjectBlaze/ReactJS_Blaze_Website/master/public/images/Screenshots/recent.png",
    ],
}


def match_device(codenames: list[str], devices: list[dict]) -> dict | None:
    lower_codes = {c.lower().strip() for c in codenames if c}
    for dev in devices:
        dev_codes = {dev["codename"].lower()}
        aliases = dev.get("aliases") or []
        for a in aliases:
            dev_codes.add(str(a).lower())
        if lower_codes & dev_codes:
            return dev
    return None


async def process_pipeline():
    run_id = str(uuid.uuid4())[:8]
    logger.info("Starting ROMRadar pipeline run %s (dry_run=%s)", run_id, settings.dry_run)

    if not settings.database_url:
        logger.warning("DATABASE_URL not set; exiting cleanly.")
        return

    with get_conn() as conn:
        if not settings.dry_run:
            deleted_cands = cleanup_stale_candidates(conn)
            if deleted_cands:
                logger.info("Cleaned up %d stale candidate ROM projects (>45d)", deleted_cands)
            conn.commit()
        sources = fetch_active_sources(conn)
        devices = fetch_all_devices(conn)
        rom_catalog = fetch_rom_catalog(conn)
        log_automation(conn, run_id, "collect", f"Starting run across {len(sources)} active sources")
        conn.commit()

    ota_sources = [s for s in sources if s["type"] == "ota_json"]
    gh_sources = [s for s in sources if s["type"] == "github_repo"]
    web_sources = [s for s in sources if s["type"] in ("sourceforge", "xda", "website")]
    tg_sources = [s for s in sources if s["type"] in ("telegram_channel", "telegram_group")]

    collected_posts = []
    failed_source_ids: set[int] = set()

    # PRIMARY: External sources first (OTA JSON -> GitHub -> SourceForge/XDA/Web)
    ota_sources.sort(key=lambda s: str(s.get("last_checked_at") or ""))
    for src in ota_sources:
        try:
            collected_posts.extend(await collect_ota_source(src))
        except Exception as e:
            logger.warning("OTA source %s failed: %s", src.get("id"), e)
            failed_source_ids.add(src["id"])

    for src in gh_sources:
        try:
            collected_posts.extend(await collect_github_releases(src))
        except Exception as e:
            logger.warning("GitHub source %s failed: %s", src.get("id"), e)
            failed_source_ids.add(src["id"])

    for src in web_sources:
        try:
            collected_posts.extend(await collect_rss_or_web(src))
        except Exception as e:
            logger.warning("Web source %s failed: %s", src.get("id"), e)
            failed_source_ids.add(src["id"])

    # SECONDARY: Telegram channels/groups (isolated so a failing session never blocks OTA/GitHub/Web)
    if tg_sources:
        try:
            with get_conn() as conn:
                known_map = {s["id"]: fetch_known_post_ids(conn, s["id"]) for s in tg_sources}
            tg_posts_by_src, tg_deleted_by_src = await run_telegram_batch(tg_sources, known_map)
            with get_conn() as conn:
                for sid, del_ids in tg_deleted_by_src.items():
                    for pid in del_ids:
                        if not settings.dry_run:
                            mark_source_post_deleted(conn, sid, pid)
                for sid, posts in tg_posts_by_src.items():
                    collected_posts.extend(posts)
                conn.commit()
        except Exception as e:
            logger.error("Telegram batch failed (external sources unaffected): %s", e)
            for s in tg_sources:
                failed_source_ids.add(s["id"])

    source_map = {s["id"]: s for s in sources}
    # Interleave posts round-robin by source_id so no channel or device is ever starved
    by_source: dict[int, list] = {}
    for p in collected_posts:
        by_source.setdefault(p.source_id, []).append(p)
    interleaved_posts = []
    max_len = max((len(v) for v in by_source.values()), default=0)
    for idx in range(max_len):
        for src_posts in by_source.values():
            if idx < len(src_posts):
                interleaved_posts.append(src_posts[idx])
    collected_posts = interleaved_posts

    logger.info("Collected %d candidate posts across %d sources (interleaved)", len(collected_posts), len(by_source))

    verified_url_cache: dict[str, tuple[bool, str]] = {}
    run_deadline = time.monotonic() + 15 * 60
    processed_count = 0
    unprocessed_source_ids: set[int] = set()

    for idx, post in enumerate(collected_posts):
        if time.monotonic() > run_deadline:
            logger.warning("Soft run time budget (15m) reached after %d posts; finishing cleanly.", processed_count)
            for rem in collected_posts[idx:]:
                unprocessed_source_ids.add(rem.source_id)
            break
        processed_count += 1
        src = source_map[post.source_id]
        content_hash = compute_content_hash(post.raw_text)

        with get_conn() as conn:
            existing_post = get_source_post(conn, post.source_id, post.external_post_id)
            if existing_post and existing_post["content_hash"] == content_hash:
                continue  # Already processed unchanged post

            # Auto-discover candidate sources
            for cand in discover_candidate_sources(post.raw_text):
                if not settings.dry_run:
                    upsert_discovered_source(conn, cand)
            conn.commit()

        structured_data = (post.extra or {}).get("structured_release")
        if structured_data:
            extracted = ExtractedRelease.model_validate(structured_data)
        else:
            if not should_process_post(post.raw_text):
                continue
            known_codes = [c for d in devices for c in [d["codename"], *(d.get("aliases") or [])] if c]
            extracted = await extract_release_info(
                post.raw_text, src["name"], known_codenames=known_codes, known_roms=rom_catalog
            )
        if not extracted or not extracted.is_rom_related:
            continue

        dl_url = extracted.download_url
        if dl_url:
            from src.collectors.rss_web import extract_codenames_from_url
            known_codes = [c for d in devices for c in [d["codename"], *(d.get("aliases") or [])] if c]
            url_codes = extract_codenames_from_url(dl_url, known_codes)
            if url_codes:
                extracted.codenames = url_codes
        matched_dev = match_device(extracted.codenames, devices)
        if dl_url and dl_url in verified_url_cache:
            link_ok, link_note = verified_url_cache[dl_url]
        else:
            link_ok, link_note = await verify_download_url(dl_url)
            if dl_url:
                verified_url_cache[dl_url] = (link_ok, link_note)
        dev_code_low = matched_dev["codename"].lower() if matched_dev else "__none__"
        src_url_low = (src.get("url") or "").lower()
        src_name_low = (src.get("name") or "").lower()
        sf_scoped_to_dev = src.get("type") == "sourceforge" and (
            f"path=/{dev_code_low}" in src_url_low or f"({dev_code_low})" in src_name_low
        )
        source_single_device = bool(
            src.get("type") == "ota_json"
            or sf_scoped_to_dev
            or (len(extracted.codenames) == 1 and dev_code_low in src_name_low)
        )
        codename_status, codename_note = verify_codename(
            matched_dev,
            devices,
            dl_url,
            post.raw_text,
            source_is_single_device=source_single_device,
        )
        score, ver_status, notes = calculate_confidence_and_status(
            extracted, matched_dev, src["reliability_score"], link_ok, link_note, codename_status=codename_status
        )

        screenshot_source_url: str | None = None
        if not post.media_urls:
            resolved_imgs, ss_src = await resolve_screenshots_from_text(post.raw_text)
            if resolved_imgs:
                post.media_urls = resolved_imgs
                screenshot_source_url = ss_src
        if not post.media_urls:
            post.media_urls = await fetch_linked_screenshots(post.raw_text)
        album_urls = (post.extra or {}).get("album_post_urls") or []
        if not post.media_urls and album_urls:
            collected_album: list[str] = []
            for aurl in album_urls[:8]:
                for img in await resolve_screenshot_url(aurl):
                    if img not in collected_album:
                        collected_album.append(img)
                if len(collected_album) >= 8:
                    break
            if collected_album:
                post.media_urls = collected_album[:8]
                screenshot_source_url = album_urls[0]
        if not post.media_urls and post.post_url and "t.me/" in post.post_url:
            resolved_tg = await resolve_screenshot_url(post.post_url)
            if resolved_tg:
                post.media_urls = resolved_tg
                screenshot_source_url = post.post_url
            else:
                post.media_urls = await fetch_linked_screenshots(f"Screenshots ({post.post_url})")

        if settings.dry_run:
            logger.info("[DRY RUN] Extracted %s (%s) -> score=%d status=%s", extracted.rom_name, extracted.codenames, score, ver_status)
            continue

        with get_conn() as conn:
            rom_id = resolve_or_create_rom_project(
                conn,
                extracted.rom_name or "Unknown ROM",
                rom_catalog,
                src,
                codename_status,
                dl_url,
            )
            if not rom_id:
                logger.debug("Skipping unrecognized/unconfirmed ROM %r from %s", extracted.rom_name, src["name"])
                continue

            # Only auto-create a new device if this release will actually be published (never add a 0-ROM device)
            if not matched_dev and extracted.device_name and extracted.codenames and extracted.download_url:
                has_required_fields = bool(
                    link_ok
                    and extracted.android_version
                    and (extracted.build_date or extracted.rom_version)
                )
                if has_required_fields:
                    candidate_dev = {"codename": extracted.codenames[0].lower(), "aliases": []}
                    cand_status, cand_note = verify_codename(
                        candidate_dev, devices, dl_url, post.raw_text, source_is_single_device=False
                    )
                    cand_score, cand_ver_status, cand_notes = calculate_confidence_and_status(
                        extracted, candidate_dev, src["reliability_score"], link_ok, link_note, codename_status=cand_status
                    )
                    if cand_ver_status in ("auto_published", "verified"):
                        auto_dev = ensure_brand_and_device(conn, extracted.device_name, extracted.codenames[0])
                        if auto_dev:
                            matched_dev = auto_dev
                            devices.append(auto_dev)
                            codename_status, codename_note = cand_status, cand_note
                            score, ver_status, notes = cand_score, cand_ver_status, cand_notes
            if not post.media_urls:
                rom_key = (extracted.rom_name or "").strip().lower()
                if rom_key in OFFICIAL_ROM_SCREENSHOTS:
                    post.media_urls = OFFICIAL_ROM_SCREENSHOTS[rom_key]
                else:
                    with conn.cursor() as cur:
                        cur.execute(
                            """
                            SELECT url
                            FROM rom_project_media
                            WHERE rom_project_id = %s
                            ORDER BY sort_order ASC, id ASC
                            """,
                            (rom_id,),
                        )
                        media_rows = cur.fetchall()
                        if media_rows:
                            post.media_urls = [r["url"] for r in media_rows]
                        else:
                            cur.execute(
                                """
                                SELECT rel.screenshots
                                FROM releases rel
                                JOIN device_roms dr ON rel.device_rom_id = dr.id
                                WHERE dr.rom_project_id = %s
                                  AND jsonb_array_length(COALESCE(rel.screenshots, '[]'::jsonb)) > 0
                                ORDER BY rel.id DESC
                                LIMIT 1
                                """,
                                (rom_id,),
                            )
                            row = cur.fetchone()
                            if row and row["screenshots"]:
                                post.media_urls = list(row["screenshots"])
            if matched_dev:
                dr_id = ensure_device_rom(
                    conn,
                    matched_dev["id"],
                    rom_id,
                    extracted.official_status,
                    extracted.codenames or [matched_dev["codename"]],
                )
            else:
                logger.debug("Skipping post %s: unmatched device codenames %s", post.post_url, extracted.codenames)
                continue

            existing_rels = get_existing_releases_for_device_rom(conn, dr_id)
            dup_id = is_duplicate_release(
                {
                    "download_url": extracted.download_url,
                    "build_date": extracted.build_date,
                    "rom_version": extracted.rom_version,
                    "variant": extracted.variant,
                },
                existing_rels,
            )

            if dup_id:
                release_id = dup_id
                with conn.cursor() as cur:
                    if post.media_urls:
                        if screenshot_source_url:
                            cur.execute(
                                """
                                UPDATE releases
                                SET screenshots = %s,
                                    screenshot_source_url = %s,
                                    screenshots_resolved_at = NOW()
                                WHERE id = %s
                                  AND (COALESCE(jsonb_array_length(screenshots), 0) = 0 OR screenshot_source_url IS NULL)
                                """,
                                (json.dumps(post.media_urls), screenshot_source_url, release_id),
                            )
                        else:
                            cur.execute(
                                """
                                UPDATE releases
                                SET screenshots = %s
                                WHERE id = %s
                                  AND COALESCE(jsonb_array_length(screenshots), 0) = 0
                                """,
                                (json.dumps(post.media_urls), release_id),
                            )
                    cur.execute(
                        """
                        SELECT r.verification_status,
                               EXISTS(
                                   SELECT 1 FROM source_posts sp
                                   WHERE sp.release_id = r.id AND sp.source_id != %s
                               ) AS has_other_source
                        FROM releases r
                        WHERE r.id = %s
                        """,
                        (src["id"], release_id),
                    )
                    rel_row = cur.fetchone()
                    if rel_row and rel_row["verification_status"] == "held" and rel_row["has_other_source"]:
                        cur.execute(
                            "UPDATE releases SET verification_status = 'auto_published' WHERE id = %s",
                            (release_id,),
                        )
                        cur.execute("UPDATE releases SET is_latest = false WHERE device_rom_id = %s", (dr_id,))
                        cur.execute(
                            """
                            UPDATE releases SET is_latest = true
                            WHERE id = (
                                SELECT id FROM releases
                                WHERE device_rom_id = %s
                                  AND verification_status IN ('auto_published', 'verified')
                                ORDER BY COALESCE(build_date, '0000-00-00') DESC, release_date DESC
                                LIMIT 1
                            )
                            """,
                            (dr_id,),
                        )
                    cur.execute(
                        "INSERT INTO release_history (release_id, change_type, diff_summary, actor) VALUES (%s, %s, %s, %s)",
                        (release_id, "edited" if existing_post else "duplicate_merged", json.dumps({"source_id": src["id"]}), "worker"),
                    )
            else:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO releases (
                            device_rom_id, android_version, rom_version, build_date, variant,
                            download_url, sha256, recovery_url, changelog_url, firmware_req,
                            gapps_req, install_notes, changelog, known_bugs, kernel_info,
                            selinux_status, screenshots, confidence_score, verification_status, verification_notes,
                            codename_status, codename_note,
                            changelog_source, file_size,
                            screenshot_source_url, screenshots_resolved_at,
                            is_latest, last_verified_at
                        ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,NOW(),false,NOW())
                        RETURNING id
                        """,
                        (
                            dr_id,
                            extracted.android_version,
                            extracted.rom_version,
                            extracted.build_date,
                            extracted.variant,
                            extracted.download_url,
                            extracted.sha256,
                            extracted.recovery_url,
                            extracted.changelog_url,
                            extracted.firmware_req,
                            extracted.gapps_req,
                            extracted.install_notes,
                            extracted.changelog,
                            extracted.known_bugs,
                            extracted.kernel_info,
                            extracted.selinux_status,
                            json.dumps(post.media_urls or []),
                            score,
                            ver_status,
                            "; ".join(notes),
                            codename_status,
                            codename_note,
                            extracted.changelog_source if extracted.changelog else "none",
                            extracted.file_size,
                            screenshot_source_url,
                        ),
                    )
                    release_id = cur.fetchone()["id"]
                    # Always mark only the newest build_date as is_latest = true
                    cur.execute("UPDATE releases SET is_latest = false WHERE device_rom_id = %s", (dr_id,))
                    cur.execute(
                        """
                        UPDATE releases SET is_latest = true
                        WHERE id = (
                            SELECT id FROM releases
                            WHERE device_rom_id = %s
                              AND verification_status IN ('auto_published', 'verified')
                            ORDER BY COALESCE(build_date, '0000-00-00') DESC, release_date DESC
                            LIMIT 1
                        )
                        """,
                        (dr_id,),
                    )

            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO source_posts (source_id, release_id, external_post_id, post_url, raw_text, content_hash, announcement_type, extracted_json, last_edited_at)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (source_id, external_post_id) DO UPDATE SET
                        raw_text = EXCLUDED.raw_text,
                        content_hash = EXCLUDED.content_hash,
                        extracted_json = EXCLUDED.extracted_json,
                        last_edited_at = NOW()
                    """,
                    (
                        src["id"],
                        release_id,
                        post.external_post_id,
                        post.post_url,
                        post.raw_text,
                        content_hash,
                        extracted.announcement_type,
                        extracted.model_dump_json(),
                        post.edited_at,
                    ),
                )

                cur.execute("UPDATE devices SET last_checked_at = NOW() WHERE id = %s", (matched_dev["id"],))
                cur.execute("UPDATE rom_projects SET last_checked_at = NOW() WHERE id = %s", (rom_id,))

            conn.commit()

            if ver_status == "auto_published" and not dup_id and matched_dev:
                try:
                    dispatch_notifications(
                        conn,
                        release_id,
                        matched_dev["id"],
                        rom_id,
                        matched_dev["name"],
                        extracted.rom_name or "Custom ROM",
                        extracted.rom_version,
                        extracted.android_version,
                    )
                except Exception as ne:
                    logger.warning("Notification dispatch failed for release %s: %s", release_id, ne)

    # Re-verify the 40 oldest-checked links per run (hide after 2 consecutive dead checks, auto-restore when alive)
    if not settings.dry_run:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, device_rom_id, download_url, dead_strikes, verification_status
                    FROM releases
                    WHERE download_url IS NOT NULL
                      AND verification_status IN ('auto_published', 'verified', 'hidden_dead')
                    ORDER BY link_checked_at ASC NULLS FIRST, id ASC
                    LIMIT 40
                    """
                )
                to_check = cur.fetchall()
        for row in to_check:
            if time.monotonic() > run_deadline:
                break
            ok, _ = await verify_download_url(row["download_url"])
            new_strikes = 0 if ok else int(row["dead_strikes"] or 0) + 1
            new_status = "ok" if ok else ("dead" if new_strikes >= 2 else "warning")
            new_ver_status = row["verification_status"]
            if not ok and new_strikes >= 2:
                new_ver_status = "hidden_dead"
            elif ok and row["verification_status"] == "hidden_dead":
                new_ver_status = "auto_published"
            with get_conn() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        UPDATE releases
                        SET link_checked_at = NOW(),
                            link_status = %s,
                            dead_strikes = %s,
                            verification_status = %s
                        WHERE id = %s
                        """,
                        (new_status, new_strikes, new_ver_status, row["id"]),
                    )
                    if new_ver_status != row["verification_status"]:
                        cur.execute("UPDATE releases SET is_latest = false WHERE device_rom_id = %s", (row["device_rom_id"],))
                        cur.execute(
                            """
                            UPDATE releases SET is_latest = true
                            WHERE id = (
                                SELECT id FROM releases
                                WHERE device_rom_id = %s
                                  AND verification_status IN ('auto_published', 'verified')
                                ORDER BY COALESCE(build_date, '0000-00-00') DESC, release_date DESC
                                LIMIT 1
                            )
                            """,
                            (row["device_rom_id"],),
                        )
                conn.commit()

    # Self-repair screenshots older than 14 days (rotate up to 20 per run; clear only after 3 failures)
    if not settings.dry_run:
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, screenshot_source_url, screenshot_fail_count
                    FROM releases
                    WHERE screenshot_source_url IS NOT NULL
                      AND (screenshots_resolved_at IS NULL OR screenshots_resolved_at < NOW() - INTERVAL '14 days')
                    ORDER BY screenshots_resolved_at ASC NULLS FIRST, id ASC
                    LIMIT 20
                    """
                )
                ss_rows = cur.fetchall()
        for row in ss_rows:
            if time.monotonic() > run_deadline:
                break
            imgs = await resolve_screenshot_url(row["screenshot_source_url"])
            with get_conn() as conn:
                with conn.cursor() as cur:
                    if imgs:
                        cur.execute(
                            """
                            UPDATE releases
                            SET screenshots = %s,
                                screenshots_resolved_at = NOW(),
                                screenshot_fail_count = 0
                            WHERE id = %s
                            """,
                            (json.dumps(imgs), row["id"]),
                        )
                    else:
                        fails = int(row["screenshot_fail_count"] or 0) + 1
                        if fails >= 3:
                            cur.execute(
                                """
                                UPDATE releases
                                SET screenshots = '[]'::jsonb,
                                    screenshots_resolved_at = NOW(),
                                    screenshot_fail_count = %s
                                WHERE id = %s
                                """,
                                (fails, row["id"]),
                            )
                        else:
                            cur.execute(
                                """
                                UPDATE releases
                                SET screenshots_resolved_at = NOW(),
                                    screenshot_fail_count = %s
                                WHERE id = %s
                                """,
                                (fails, row["id"]),
                            )
                conn.commit()

    # Rotating automatic device channel discovery slot (only if budget remains)
    if not settings.dry_run and time.monotonic() < run_deadline - 60:
        try:
            from src.discovery import run_device_discovery_slot
            with get_conn() as conn:
                disc_res = await run_device_discovery_slot(conn, devices, rom_catalog, dry_run=False)
                if disc_res:
                    active_cnt = sum(1 for r in disc_res if r["result"].passed)
                    log_automation(conn, run_id, "discovery", f"Evaluated {len(disc_res)} channels, activated {active_cnt}")
                    conn.commit()
        except Exception as e:
            logger.warning("Device discovery slot error (non-fatal): %s", e)

    # Update source check timestamps, run cleanup job, and write heartbeat
    if not settings.dry_run:
        with get_conn() as conn:
            for src in sources:
                if src["id"] in failed_source_ids:
                    record_source_failure(conn, src["id"])
                elif src["id"] in unprocessed_source_ids:
                    # Do not advance cursor past unprocessed posts when budget stops early
                    continue
                else:
                    src_posts = [p for p in collected_posts if p.source_id == src["id"]]
                    seen_ids = [int(p.external_post_id) for p in src_posts if p.external_post_id.isdigit()]
                    if src.get("_max_seen_id") and str(src["_max_seen_id"]).isdigit():
                        seen_ids.append(int(src["_max_seen_id"]))
                    max_id = str(max(seen_ids)) if seen_ids else None
                    mark_source_checked(conn, src["id"], max_id)
            cleanup_stats = run_cleanup_job(conn)
            log_automation(conn, run_id, "publish", f"Completed run; processed {len(collected_posts)} posts; cleanup={cleanup_stats}")
            log_automation(conn, run_id, "heartbeat", f"Success heartbeat; processed {processed_count} posts")
            conn.commit()


if __name__ == "__main__":
    asyncio.run(process_pipeline())
