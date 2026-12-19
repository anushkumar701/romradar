# ROMRadar Secrets & Environment Variables

Never commit `.env`, `.env.local`, or secret values to GitHub. Configure secrets in:
- **Vercel** (`Settings → Environment Variables`) for the Next.js web app
- **GitHub Actions** (`Settings → Secrets and variables → Actions`) for the Python worker and backups

## Web App (`web/.env.example`)

| Variable | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | Vercel | Neon PostgreSQL connection string |
| `ADMIN_SESSION_SECRET` | Vercel | 32+ char HMAC secret for admin session cookies |
| `ADMIN_USERNAME` | Vercel | Admin login username |
| `ADMIN_PASSWORD` | Vercel | Admin login password |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Vercel (`Config`) | Public VAPID key for browser Web Push |
| `NEXT_PUBLIC_SITE_URL` | Vercel (`Config`) | Base site URL (`https://romradar.vercel.app`) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Vercel (`Config`, optional) | Cloudflare Turnstile public site key |
| `TURNSTILE_SECRET_KEY` | Vercel (optional) | Cloudflare Turnstile server verification secret |
| `UPSTASH_REDIS_REST_URL` | Vercel (optional) | Upstash Redis REST URL for rate limiting |
| `UPSTASH_REDIS_REST_TOKEN` | Vercel (optional) | Upstash Redis REST token |
| `GOOGLE_SAFE_BROWSING_KEY` | Vercel (optional) | Google Safe Browsing API key for `/api/submissions` |
| `IP_HASH_SALT` | Vercel (optional) | HMAC salt for IP hashing in rate limiting & votes |

## Worker & Backups (`worker/.env.example`)

| Variable | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | GitHub Secrets | Neon PostgreSQL connection string |
| `TELEGRAM_API_ID` | GitHub Secrets | Telegram MTProto API ID (`my.telegram.org`) |
| `TELEGRAM_API_HASH` | GitHub Secrets | Telegram MTProto API hash |
| `TELEGRAM_SESSION_STRING` | GitHub Secrets | Telethon `StringSession` from `generate_tg_session.py` |
| `GEMINI_API_KEY` | GitHub Secrets | Google Gemini Flash API key |
| `GROQ_API_KEY` (or `GROQ`) | GitHub Secrets | Groq free-tier fallback API key |
| `GITHUB_TOKEN` | Built-in | GitHub Actions token for GitHub Releases API |
| `SITE_URL` | GitHub Secrets | Public site URL for links in alerts |
| `VAPID_PUBLIC_KEY` | GitHub Secrets | Web Push public key |
| `VAPID_PRIVATE_KEY` | GitHub Secrets | Web Push private key |
| `VAPID_SUBJECT` | GitHub Secrets | `mailto:admin@romradar.dev` |
| `RESEND_API_KEY` | GitHub Secrets | Resend API key |
| `RESEND_FROM_EMAIL` | GitHub Secrets (optional) | Verified sender email |
| `ALERT_BOT_TOKEN` | GitHub Secrets (optional) | Telegram bot token for failure & release alerts |
| `ALERT_CHAT_ID` | GitHub Secrets (optional) | Telegram chat/channel ID for failure alerts |
| `TELEGRAM_ALERT_CHANNEL_ID` | GitHub Secrets (optional) | Telegram channel ID for new-release alerts |
| `R2_ENDPOINT` | GitHub Secrets (optional) | Cloudflare R2 S3 endpoint URL |
| `R2_ACCESS_KEY_ID` | GitHub Secrets (optional) | Cloudflare R2 access key ID |
| `R2_SECRET_ACCESS_KEY` | GitHub Secrets (optional) | Cloudflare R2 secret access key |
| `R2_PUBLIC_BUCKET` | GitHub Secrets (optional) | Public R2 bucket for WebP screenshot cache |
| `R2_PUBLIC_BASE_URL` | GitHub Secrets (optional) | Public base URL (e.g. `https://pub-xxx.r2.dev`) |
| `R2_BACKUP_BUCKET` | GitHub Secrets (optional) | **Private** R2 bucket for weekly `pg_dump` backups |

## Note on Email Delivery (Resend)

Email notifications are stored with **double opt-in** (`confirm_token`, `confirmed_at`), and the worker only sends emails to confirmed rows. Because ROMRadar does not yet have a custom domain or a verified sending domain in Resend, live email delivery is disabled until you:
1. Add a custom domain to Vercel and verify its DNS records (SPF/DKIM) in **Resend**.
2. Set `RESEND_FROM_EMAIL` in GitHub Secrets to an address on that verified domain (e.g. `ROMRadar <alerts@yourdomain.com>`).
