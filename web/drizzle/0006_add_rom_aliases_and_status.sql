-- Additive migration: add rom_projects.status, rom_projects.supported_brands_only, and rom_aliases table
ALTER TABLE "rom_projects" ADD COLUMN IF NOT EXISTS "status" text DEFAULT 'active' NOT NULL;
ALTER TABLE "rom_projects" ADD COLUMN IF NOT EXISTS "supported_brands_only" jsonb;

CREATE TABLE IF NOT EXISTS "rom_aliases" (
  "id" serial PRIMARY KEY NOT NULL,
  "rom_project_id" integer NOT NULL REFERENCES "rom_projects"("id") ON DELETE CASCADE,
  "alias" text NOT NULL,
  "normalized" text NOT NULL UNIQUE
);
CREATE INDEX IF NOT EXISTS "rom_aliases_project_idx" ON "rom_aliases" ("rom_project_id");
