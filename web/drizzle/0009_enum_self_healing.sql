ALTER TYPE "verification_status" ADD VALUE IF NOT EXISTS 'held';
ALTER TYPE "verification_status" ADD VALUE IF NOT EXISTS 'hidden_dead';
ALTER TYPE "report_status" ADD VALUE IF NOT EXISTS 'confirmed_dead';
ALTER TYPE "report_status" ADD VALUE IF NOT EXISTS 'link_working';
