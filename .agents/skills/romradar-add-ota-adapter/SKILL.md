---
name: romradar-add-ota-adapter
description: Step-by-step procedure for adding a collector for a custom ROM's official OTA, API, GitHub or SourceForge source to ROMRadar. Use when adding or fixing support for a ROM family or device list.
---

# Add an OTA / source adapter

## Instructions
1. Find the ROM's official machine-readable source (OTA JSON, API, GitHub releases, SourceForge RSS, device list). Open it live and confirm the real URL and format. Save a trimmed sample as a test fixture. If there is no usable official source, stop and report it.
2. Create the adapter in worker/src/collectors/ota/<rom>.py. For each device in the catalog (codename + aliases) it fetches builds and maps them to our release fields. Include the maintainer's own changelog text when the source provides one; never write one.
3. Derive the device from the URL/filename codename. Do not trust the source's linked device when the URL says otherwise.
4. Respect rate limits and the run budget. Use the work queue (romradar-work-queue); do not run every adapter every cycle.
5. Register the ROM in rom_projects/rom_aliases if missing (normalized name, official website, status). Do not invent a website or logo.
6. Add fixture tests for parsing and for the mapping. Run pytest.

## Constraints
- Allowlisted hosts and https only. No scraping of sites that forbid it.
- Store only links and metadata, never files.
