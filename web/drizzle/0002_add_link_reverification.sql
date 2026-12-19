-- Additive migration: add link re-verification tracking to releases
ALTER TABLE "releases" ADD COLUMN IF NOT EXISTS "link_checked_at" timestamp;
ALTER TABLE "releases" ADD COLUMN IF NOT EXISTS "link_status" text DEFAULT 'unknown' NOT NULL;
ALTER TABLE "releases" ADD COLUMN IF NOT EXISTS "dead_strikes" integer DEFAULT 0 NOT NULL;
