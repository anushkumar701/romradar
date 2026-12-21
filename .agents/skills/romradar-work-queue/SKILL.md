---
name: romradar-work-queue
description: How ROMRadar splits large searches and collections into small database tasks that run across many nights without manual splitting. Use when adding a new kind of background job or changing the nightly/daytime workflows.
---

# Self-splitting work queue

## Instructions
- Large work is never run as one block. It becomes small idempotent tasks in the work_items table (kind, target, priority, state, attempts, next_run_at, lease_expires_at, last_error).
- A planner runs first each run and creates missing tasks for everything that is due. Priority = tier weight + never-searched bonus + aging, so rare devices eventually run.
- Workers claim tasks with SELECT ... FOR UPDATE SKIP LOCKED and a lease. Expired leases return to pending, so cancelled runs lose nothing.
- Each run is time-budgeted: keep claiming while the remaining budget exceeds the measured P90 duration of that task kind, then stop cleanly.
- Quotas per run keep freshness alive (about 50% collection, 30% discovery, 20% maintenance; unused share flows over).
- Failures retry with exponential backoff up to 5 attempts, then the task is deferred 30 days. Done tasks are deleted after 7 days.
- Telegram tasks run only in the single sequential Telegram job. Non-Telegram tasks may use dynamic matrix shards that claim disjoint tasks.
- Nightly workflow runs mostly at night IST (cron 17:30 and 18:30 UTC as backup, skipping if a nightly run succeeded in the last 18 hours). A light daytime run covers tier-1 sources only.

## Always
Make every task kind idempotent and test the planner, leases, batch sizing and backoff.
