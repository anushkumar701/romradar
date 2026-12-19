# Restoring ROMRadar PostgreSQL Backups

Backups are created weekly by `.github/workflows/backup-db.yml` using `pg_dump` and stored in a **private** Cloudflare R2 bucket (`R2_BACKUP_BUCKET`). Backups are never uploaded as GitHub Actions artifacts because the repository is public and the `subscriptions` table contains user email addresses.

## Prerequisites
- `postgresql-client` (`psql`)
- `awscli` configured with your R2 `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`
- Target `DATABASE_URL` (e.g., a fresh Neon branch or project)

## Restore Steps

1. List available backups:
   ```bash
   aws s3 ls "s3://${R2_BACKUP_BUCKET}/backups/" --endpoint-url "$R2_ENDPOINT"
   ```

2. Download the backup you want to restore:
   ```bash
   aws s3 cp "s3://${R2_BACKUP_BUCKET}/backups/romradar_YYYY-MM-DD_HHMMSS.sql.gz" ./backup.sql.gz \
     --endpoint-url "$R2_ENDPOINT"
   ```

3. Restore into a clean target database (recommended: test on a new Neon branch first):
   ```bash
   gunzip -c ./backup.sql.gz | psql "$DATABASE_URL"
   ```

4. Clean up the local dump file when finished:
   ```bash
   rm -f ./backup.sql.gz
   ```
