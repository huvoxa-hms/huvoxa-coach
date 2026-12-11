CREATE TABLE "coachee_reports" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"title" text NOT NULL,
	"text_enc" text NOT NULL,
	"shared_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "coachees" ADD COLUMN "preferred_name" text;--> statement-breakpoint
ALTER TABLE "coachee_reports" ADD CONSTRAINT "coachee_reports_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "coachee_reports_coachee_idx" ON "coachee_reports" USING btree ("coachee_id");