ALTER TABLE "sources" ADD COLUMN IF NOT EXISTS "discovered_for_device_id" integer REFERENCES "devices"("id") ON DELETE SET NULL;
ALTER TABLE "sources" ADD COLUMN IF NOT EXISTS "discovery_score" integer;
ALTER TABLE "sources" ADD COLUMN IF NOT EXISTS "validated_at" timestamp;
ALTER TABLE "sources" ADD COLUMN IF NOT EXISTS "validation_state" text DEFAULT 'active' NOT NULL;
ALTER TABLE "sources" ADD COLUMN IF NOT EXISTS "rejected_until" timestamp;
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "last_discovery_at" timestamp;
