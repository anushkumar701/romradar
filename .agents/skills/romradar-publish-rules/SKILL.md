---
name: romradar-publish-rules
description: How ROMRadar decides whether a release is published, held or rejected, including codename verification, device derivation from URLs, link health and official/unofficial labeling. Use when touching verifier.py, runner.py, match_device, collectors or anything that publishes releases.
---

# Release publish rules

## Rules
- There is no human review queue. A release is either published or "held" (hidden).
- Publish only if ALL hold: codename check is `verified` or `source_mapped`; the download link is alive; android_version is present; build_date or rom_version is present.
- Codename check (worker/src/pipeline/verify_codename.py): match the device codename and aliases with alphanumeric token boundaries on the download URL, filename and post text. "stone" must not match inside "moonstone". If another known device codename also appears, the result is `conflict` (held).
- Derive the device from the URL folder/filename codename (for example the segment after /files/ on SourceForge). Never fall back to a source's linked device when the URL names a different known codename.
- A held release publishes automatically when a second independent source confirms the same build. Held releases older than 30 days are deleted.
- Labels: "Official" (official OTA/maintainer source), "Unofficial · maintainer", "Unofficial · community-posted". Community-posted builds need: verified codename, allowlisted host, Google Safe Browsing pass, live link, and a second source or an admin/owner poster.
- Link health: re-check rotating batches; treat 401/403/405 as not dead; hide after 2 consecutive dead checks; restore automatically when alive.

## Always add tests
Use real example paths (bitra, Pong, veux, moonstone/stone) as pytest fixtures.
