ALTER TABLE "coach_profiles" ADD COLUMN "brand_logo_enc" text;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "duration_minutes" integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "place" text;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "timezone" text DEFAULT 'Asia/Dubai' NOT NULL;