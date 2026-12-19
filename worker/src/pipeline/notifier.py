import json
import logging
import os
import httpx
from pywebpush import webpush, WebPushException

from src.config import settings

logger = logging.getLogger(__name__)


def dispatch_notifications(conn, release_id: int, device_id: int, rom_project_id: int, device_name: str, rom_name: str, rom_version: str | None, android_version: str | None):
    """Sends Email (Resend), Browser Web Push, and optional Telegram channel alert."""
    base_url = (os.getenv("WEB_URL") or settings.site_url).rstrip("/")
    release_url = f"{base_url}/roms/{release_id}"

    bot_token = os.getenv("ALERT_BOT_TOKEN") or ""
    channel_id = os.getenv("TELEGRAM_ALERT_CHANNEL_ID") or os.getenv("ALERT_CHAT_ID") or ""
    if bot_token and channel_id:
        try:
            msg = (
                f"New ROM Release: {rom_name} {rom_version or ''}\n"
                f"Device: {device_name}\n"
                f"Android: {android_version or 'Unknown'}\n"
                f"{release_url}"
            )
            httpx.post(
                f"https://api.telegram.org/bot{bot_token}/sendMessage",
                json={"chat_id": channel_id, "text": msg},
                timeout=10.0,
            )
        except Exception as e:
            logger.warning("Telegram release alert failed: %s", e)

    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT * FROM subscriptions
            WHERE is_active = true
              AND (type = 'web_push' OR confirmed_at IS NOT NULL)
              AND (device_id IS NULL OR device_id = %s)
              AND (rom_project_id IS NULL OR rom_project_id = %s)
            """,
            (device_id, rom_project_id),
        )
        subs = cur.fetchall()

    for sub in subs:
        if sub["type"] == "email" and sub.get("email") and settings.resend_api_key:
            unsub_url = f"{base_url}/api/subscriptions/unsubscribe?token={sub['unsubscribe_token']}"
            try:
                httpx.post(
                    "https://api.resend.com/emails",
                    headers={"Authorization": f"Bearer {settings.resend_api_key}"},
                    json={
                        "from": settings.resend_from_email,
                        "to": [sub["email"]],
                        "subject": f"[ROMRadar] {rom_name} {rom_version or ''} for {device_name}",
                        "html": (
                            f"<p>New release: <strong>{rom_name} {rom_version or ''}</strong> "
                            f"(Android {android_version or 'Unknown'}) for {device_name}.</p>"
                            f"<p><a href='{release_url}'>View Release</a> | "
                            f"<a href='{unsub_url}'>Unsubscribe</a></p>"
                        ),
                    },
                    timeout=10.0,
                )
            except Exception as e:
                logger.warning("Email send failed: %s", e)

        elif sub["type"] == "web_push" and sub.get("push_subscription") and settings.vapid_private_key:
            try:
                webpush(
                    subscription_info=sub["push_subscription"],
                    data=json.dumps({
                        "title": f"{rom_name} for {device_name}",
                        "body": f"Version {rom_version or 'New'} (Android {android_version or '?'}) is available.",
                        "url": release_url,
                    }),
                    vapid_private_key=settings.vapid_private_key,
                    vapid_claims={"sub": settings.vapid_subject},
                )
            except WebPushException as e:
                logger.warning("WebPush failed: %s", e)
                if "410" in str(e) or "404" in str(e):
                    with conn.cursor() as cur:
                        cur.execute("UPDATE subscriptions SET is_active = false WHERE id = %s", (sub["id"],))
