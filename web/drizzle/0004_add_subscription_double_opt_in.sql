-- Additive migration: add double opt-in columns to subscriptions
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "confirm_token" text;
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "confirmed_at" timestamp;
CREATE UNIQUE INDEX IF NOT EXISTS "subscriptions_confirm_token_idx" ON "subscriptions" ("confirm_token");
