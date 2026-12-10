ALTER TABLE "ai_requests" ADD COLUMN "charged_org_id" text;--> statement-breakpoint
ALTER TABLE "organisations" ADD COLUMN "credits_pool" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "org_id" text;