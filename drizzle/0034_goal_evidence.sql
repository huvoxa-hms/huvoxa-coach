ALTER TABLE "goals" ADD COLUMN IF NOT EXISTS "baseline_enc" text;
--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN IF NOT EXISTS "review_on" timestamp with time zone;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "goal_evidence" ("id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL, "coachee_id" text NOT NULL REFERENCES "public"."coachees"("id") ON DELETE cascade, "kind" text NOT NULL, "result" text NOT NULL, "note_enc" text NOT NULL, "source" text, "observed_on" timestamp with time zone DEFAULT now() NOT NULL, "shareable" boolean DEFAULT false NOT NULL, "created_at" timestamp with time zone DEFAULT now() NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "goal_evidence_coachee_idx" ON "goal_evidence" ("coachee_id","observed_on");
