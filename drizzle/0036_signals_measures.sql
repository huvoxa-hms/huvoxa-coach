CREATE TABLE IF NOT EXISTS "signal_dismissals" ("id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL, "coach_id" text NOT NULL, "coachee_id" text NOT NULL REFERENCES "coachees"("id") ON DELETE CASCADE, "key" text NOT NULL, "created_at" timestamp with time zone DEFAULT now() NOT NULL);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "signal_dismissals_unique" ON "signal_dismissals" ("coachee_id","key");
--> statement-breakpoint
ALTER TABLE "experiment_checkins" ADD COLUMN IF NOT EXISTS "decided_by" text;
--> statement-breakpoint
ALTER TABLE "experiment_checkins" ADD COLUMN IF NOT EXISTS "measure_value" integer;
--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN IF NOT EXISTS "measure_label" text;
