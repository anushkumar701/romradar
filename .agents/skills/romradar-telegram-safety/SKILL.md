---
name: romradar-telegram-safety
description: Rules for reading Telegram channels and groups safely in ROMRadar's worker (Telethon session, search, validation, collection). Use when editing anything in worker/src/collectors/telegram*, discovery or catalog search code.
---

# Telegram safety

## Rules
- Read public channels and public group previews only. Never join a channel/group and never post, react or message with the account.
- Use the StringSession from TELEGRAM_SESSION_STRING. Never commit a session. Use a spare account.
- Only ONE job may use the Telegram session at a time. Never shard Telegram work in parallel.
- Wait at least 3 seconds between searches. On FloodWaitError stop the Telegram slot for that run and defer the task (next_run_at = now + wait + jitter). Never retry in a tight loop.
- Respect the nightly cap on device searches (default 40) and the run budget.
- Masked links (MessageEntityTextUrl) and album photos (grouped_id / msg.media) must be preserved.
- Validate a candidate group by scoring its last ~30 public posts (device/codename match, recent builds with allowlisted download links, ROM names, chat noise, spam). Unreadable groups are marked "unreadable" and skipped.
- A failing Telegram session must never block OTA/GitHub/SourceForge collectors.

## Always
Add or update fixture-based tests for the scoring function and the collectors.
