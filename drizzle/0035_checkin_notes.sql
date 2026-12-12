ALTER TABLE "experiment_checkins" ADD COLUMN IF NOT EXISTS "happened_enc" text;
--> statement-breakpoint
ALTER TABLE "experiment_checkins" ADD COLUMN IF NOT EXISTS "hard_enc" text;
