-- Additive migration: add marketing_names and preflash jsonb columns to devices
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "marketing_names" jsonb DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "preflash" jsonb DEFAULT '[]'::jsonb NOT NULL;
