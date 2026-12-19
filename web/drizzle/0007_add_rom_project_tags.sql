-- Additive migration: add factual tags jsonb to rom_projects
ALTER TABLE "rom_projects" ADD COLUMN IF NOT EXISTS "tags" jsonb;
