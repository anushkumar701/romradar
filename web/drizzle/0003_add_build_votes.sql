-- Additive migration: add build_votes table
CREATE TABLE IF NOT EXISTS "build_votes" (
  "id" serial PRIMARY KEY NOT NULL,
  "release_id" integer NOT NULL REFERENCES "releases"("id") ON DELETE CASCADE,
  "voter_hash" text NOT NULL,
  "verdict" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "build_votes_unique_idx" ON "build_votes" ("release_id", "voter_hash");
