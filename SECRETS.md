# ROMRadar Secrets & Environment Variables

Never commit `.env`, `.env.local`, or secret values to GitHub. Configure secrets in:
- **Vercel** (`Settings → Environment Variables`) for the Next.js web app
- **GitHub Actions** (`Settings → Secrets and variables → Actions`) for the Python worker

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
| `GOOGLE_SAFE_BROWSING_KEY` | Vercel (optional) | Google Safe Browsing API key for `/api/submissions` |
| `IP_HASH_SALT` | Vercel (optional) | HMAC salt for IP hashing in Postgres `rate_limits` |

## Worker (`worker/.env.example`)

| Variable | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | GitHub Secrets | Neon PostgreSQL connection string |
| `TELEGRAM_API_ID` | GitHub Secrets | Telegram MTProto API ID (`my.telegram.org`) |
| `TELEGRAM_API_HASH` | GitHub Secrets | Telegram MTProto API hash |
| `TELEGRAM_SESSION_STRING` | GitHub Secrets | Telethon `StringSession` from `generate_tg_session.py` |
| `GEMINI_API_KEY` | GitHub Secrets | Google Gemini Flash API key |
| `GROQ_API_KEY` (or `GROQ`) | GitHub Secrets | Groq free-tier fallback API key |
| `GITHUB_TOKEN` | Built-in | GitHub Actions token for GitHub Releases & Contents API |
| `DRIVE_API_KEY` | GitHub Secrets (optional) | Google Drive API key for resolving Drive screenshot folders |
| `SITE_URL` | GitHub Secrets | Public site URL for links in alerts |
| `VAPID_PUBLIC_KEY` | GitHub Secrets | Web Push public key |
| `VAPID_PRIVATE_KEY` | GitHub Secrets | Web Push private key |
| `VAPID_SUBJECT` | GitHub Secrets | `mailto:admin@romradar.dev` |
| `ALERT_BOT_TOKEN` | GitHub Secrets (optional) | Telegram bot token for 24h no-success & new-release alerts |
| `ALERT_CHAT_ID` | GitHub Secrets (optional) | Telegram chat/channel ID for 24h no-success alerts |
| `TELEGRAM_ALERT_CHANNEL_ID` | GitHub Secrets (optional) | Telegram channel ID for new-release alerts |

## Note on Email Delivery (Disabled)

Web Push notifications work out of the box using VAPID keys. Email notifications/digests are intentionally disabled because ROMRadar does not have a custom domain or a verified sending domain in Resend. To enable email alerts later, verify a custom domain in Resend and configure `RESEND_API_KEY` and `RESEND_FROM_EMAIL`.
