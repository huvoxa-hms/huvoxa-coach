ALTER TABLE "coachees" ADD COLUMN "practice_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "coachees" ADD COLUMN "practice_weekly" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "coachees" ADD COLUMN "practice_minutes" integer DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "coachees" ADD COLUMN "practice_scenarios" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "coachees" ADD COLUMN "practice_consent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "coachees" ADD COLUMN "practice_consent_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "rehearsals" ADD COLUMN "standing" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "rehearsals" ADD COLUMN "transcript_enc" text;--> statement-breakpoint
ALTER TABLE "rehearsals" ADD COLUMN "retain_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "rehearsals" ADD COLUMN "transcript_deleted_at" timestamp with time zone;