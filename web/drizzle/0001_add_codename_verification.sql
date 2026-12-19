-- Additive migration: add codename verification tracking to releases
ALTER TABLE "releases" ADD COLUMN IF NOT EXISTS "codename_status" text DEFAULT 'unverified' NOT NULL;
ALTER TABLE "releases" ADD COLUMN IF NOT EXISTS "codename_note" text;
