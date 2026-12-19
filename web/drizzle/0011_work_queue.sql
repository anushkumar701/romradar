CREATE TABLE IF NOT EXISTS "work_items" (
  "id" serial PRIMARY KEY NOT NULL,
  "kind" text NOT NULL,
  "target_type" text NOT NULL,
  "target_id" integer NOT NULL,
  "priority" integer DEFAULT 0 NOT NULL,
  "state" text DEFAULT 'pending' NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "next_run_at" timestamp DEFAULT now() NOT NULL,
  "claimed_by" text,
  "lease_expires_at" timestamp,
  "duration_ms" integer,
  "last_result" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "last_error" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "work_items_sched_idx"
  ON "work_items" ("state", "next_run_at", "priority");

CREATE UNIQUE INDEX IF NOT EXISTS "work_items_open_unique_idx"
  ON "work_items" ("kind", "target_type", "target_id")
  WHERE "state" IN ('pending', 'running', 'failed');
