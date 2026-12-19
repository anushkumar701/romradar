# ROMRadar — Custom ROM Discovery Platform

An automated, scalable Android Custom ROM discovery platform built to run on **₹0/month** free-tier infrastructure (**Vercel + Neon PostgreSQL + GitHub Actions + Gemini/Groq Free Tiers**).

Initial launch device: **POCO X4 Pro 5G (`veux` / `peux`)**, designed to expand to any Android brand or codename without architectural changes.

## Architecture

- `web/`: **Next.js App Router + TypeScript + Tailwind CSS + Drizzle ORM** (Public discovery UI, ROM comparison, LocalStorage bookmarks, Email/Web Push subscriptions, and secure `/admin` dashboard).
- `worker/`: **Python 3.11+ Pipeline** (`Telethon` MTProto incremental collector, GitHub Releases, SourceForge/XDA RSS, Gemini Flash + Groq fallback AI extractor, deduplicator, link verifier, and notification dispatcher).
- `.github/workflows/collect-roms.yml`: Scheduled cron job (every 30 minutes) running the Python collector for free.

## Quick Local Setup

### 1. Database (Neon Free Tier)
1. Create a free PostgreSQL database at [neon.tech](https://neon.tech).
2. Copy the connection string into `web/.env` and `worker/.env`.

### 2. Web App (`web/`)
```bash
cd web
cp .env.example .env
npm install
npm run db:push
npm run db:seed
npm run dev
```

### 3. Python Collector (`worker/`)
```bash
cd worker
cp .env.example .env
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m pytest
python -m src.pipeline.runner
```

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the complete ₹0/month production deployment guide.
