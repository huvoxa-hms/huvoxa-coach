ALTER TABLE "coachees" ADD COLUMN IF NOT EXISTS "invoicing_enabled" boolean DEFAULT false NOT NULL;
