ALTER TABLE "sponsor_links" ALTER COLUMN "coachee_agreed_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "sponsor_links" ADD COLUMN "sections" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "sponsor_links" ADD COLUMN "approved" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "sponsor_links" ADD COLUMN "status" text DEFAULT 'awaiting' NOT NULL;--> statement-breakpoint
ALTER TABLE "sponsor_links" ADD COLUMN "themes_enc" text;--> statement-breakpoint
ALTER TABLE "sponsor_links" ADD COLUMN "responded_at" timestamp with time zone;--> statement-breakpoint
UPDATE "sponsor_links" SET "status" = 'active', "sections" = '["goal","confidence","sessions","experiments","activities"]'::jsonb, "approved" = '["goal","confidence","sessions","experiments","activities"]'::jsonb, "responded_at" = "coachee_agreed_at";
