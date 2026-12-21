---
name: romradar-guardrails
description: Core non-negotiable rules for any change to ROMRadar (Android custom ROM discovery site: Next.js 15 + Drizzle in web/, Python worker in worker/, Neon free, GitHub Actions). Use for every task that edits code, schema, workflows or data in this repo.
---

# ROMRadar guardrails

## Goal
ROMRadar is a one-time, fire-and-forget project that must run for ₹0/month and update itself. The owner only opens /admin to handle reports and submissions.

## Rules
- Never host or mirror ROM ZIPs or screenshots. Link or hotlink the original source only.
- Never invent data: no AI-written changelogs, descriptions, URLs, logos or screenshots. Missing values show "Not provided by the maintainer".
- Database changes are additive Drizzle migrations only. Never delete or rewrite existing rows except through the cleanup job or a data correction the owner approved.
- Never print, log or commit secrets. Every new env var goes into .env.example and SECRETS.md. Only public keys may use NEXT_PUBLIC_.
- Prefer few external services; stay inside free tiers (Neon 0.5 GB, GitHub Actions on a public repo, Vercel hobby).
- Keep `pytest -v` (worker) and `tsc --noEmit` (web) green. One git commit per task.
- Verify every external URL, API and page format against the live source before relying on it. If it cannot be verified, say so; do not guess.
- STOP and ask the owner before: modifying existing rows, applying a design change, or anything that costs money.

## Process
1. Read the relevant files first and state a short plan listing the real files to touch.
2. Make the change with tests.
3. Run pytest and tsc, fix failures, then commit.
4. Report what changed, new env vars, and manual steps the owner must do.
