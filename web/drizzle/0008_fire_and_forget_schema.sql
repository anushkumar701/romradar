-- Additive migration: fire-and-forget schema additions
CREATE TABLE IF NOT EXISTS "rate_limits" (
  "id" serial PRIMARY KEY NOT NULL,
  "key_hash" text NOT NULL UNIQUE,
  "window_start" timestamp DEFAULT now() NOT NULL,
  "count" integer DEFAULT 1 NOT NULL,
  "expires_at" timestamp NOT NULL
);

ALTER TABLE "rom_projects" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;
ALTER TABLE "rom_projects" ADD COLUMN IF NOT EXISTS "telegram_url" text;
ALTER TABLE "rom_projects" ADD COLUMN IF NOT EXISTS "ota_type" text;
ALTER TABLE "rom_projects" ADD COLUMN IF NOT EXISTS "ota_config" jsonb;
ALTER TABLE "rom_projects" ADD COLUMN IF NOT EXISTS "last_checked_at" timestamp;

CREATE TABLE IF NOT EXISTS "rom_project_media" (
  "id" serial PRIMARY KEY NOT NULL,
  "rom_project_id" integer NOT NULL REFERENCES "rom_projects"("id") ON DELETE CASCADE,
  "url" text NOT NULL,
  "caption" text,
  "sort_order" integer DEFAULT 0 NOT NULL
);
CREATE INDEX IF NOT EXISTS "rom_project_media_proj_idx" ON "rom_project_media" ("rom_project_id");

ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "last_checked_at" timestamp;

ALTER TABLE "releases" ADD COLUMN IF NOT EXISTS "changelog_source" text DEFAULT 'none' NOT NULL;
ALTER TABLE "releases" ADD COLUMN IF NOT EXISTS "screenshot_source_url" text;
ALTER TABLE "releases" ADD COLUMN IF NOT EXISTS "screenshots_resolved_at" timestamp;
ALTER TABLE "releases" ADD COLUMN IF NOT EXISTS "screenshot_fail_count" integer DEFAULT 0 NOT NULL;
ALTER TABLE "releases" ADD COLUMN IF NOT EXISTS "file_size" text;

ALTER TABLE "sources" ADD COLUMN IF NOT EXISTS "consecutive_failures" integer DEFAULT 0 NOT NULL;
ALTER TABLE "sources" ADD COLUMN IF NOT EXISTS "next_retry_at" timestamp;
