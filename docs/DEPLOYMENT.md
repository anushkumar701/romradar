# ₹0/Month Production Deployment Guide

## 1. Neon PostgreSQL (Free Tier — 1 GB, No Auto-Pause)
1. Sign up at [neon.tech](https://neon.tech) and create a project `romradar`.
2. Copy the `DATABASE_URL` (`postgresql://...?sslmode=require`).
3. Push schema & seed POCO X4 Pro 5G (`veux` / `peux`):
   ```bash
   cd web
   DATABASE_URL="your_neon_url" npm run db:push
   DATABASE_URL="your_neon_url" npm run db:seed
   ```

## 2. Vercel (Free Hobby Tier — Next.js Website & Admin)
1. Push this repository to GitHub.
2. Import the repository in [vercel.com](https://vercel.com) and set **Root Directory** to `web`.
3. Add Environment Variables in Vercel:
   - `DATABASE_URL`
   - `ADMIN_SESSION_SECRET` (generate with `openssl rand -hex 32`)
   - `ADMIN_USERNAME` and `ADMIN_PASSWORD`
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (generate with `npx web-push generate-vapid-keys`)
   - `RESEND_API_KEY` and `RESEND_FROM_EMAIL` (optional, from [resend.com](https://resend.com))
   - `NEXT_PUBLIC_SITE_URL` (your `https://your-app.vercel.app`)

## 3. GitHub Actions (Free Scheduled Collector & AI Worker)
1. In your GitHub repo **Settings → Secrets and variables → Actions**, add:
   - `DATABASE_URL`
   - `GEMINI_API_KEY` (from [aistudio.google.com](https://aistudio.google.com))
   - `GROQ_API_KEY` (optional fallback from [console.groq.com](https://console.groq.com))
   - `TELEGRAM_API_ID`, `TELEGRAM_API_HASH`, `TELEGRAM_SESSION_STRING` (from [my.telegram.org](https://my.telegram.org) + Telethon `StringSession`)
2. Enable GitHub Actions. The workflow `.github/workflows/collect-roms.yml` will run every 30 minutes automatically (or manually via **Run workflow**).
