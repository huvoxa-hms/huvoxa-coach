CREATE TABLE "coach_insights" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"coachee_id" text NOT NULL,
	"signal_hash" text NOT NULL,
	"content" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dismissed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "resource_audience" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"resource_id" text NOT NULL,
	"coachee_id" text NOT NULL,
	"state" text DEFAULT 'suggested' NOT NULL,
	"reason" text,
	"shared_at" timestamp with time zone,
	"viewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resources" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"kind" text DEFAULT 'article' NOT NULL,
	"source" text,
	"note" text,
	"topic" text,
	"origin" text DEFAULT 'coach' NOT NULL,
	"audience" text DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "coach_profiles" ADD COLUMN "weekly_ai_review" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "coach_insights" ADD CONSTRAINT "coach_insights_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coach_insights" ADD CONSTRAINT "coach_insights_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_audience" ADD CONSTRAINT "resource_audience_resource_id_resources_id_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resource_audience" ADD CONSTRAINT "resource_audience_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "coach_insights_coachee_idx" ON "coach_insights" USING btree ("coachee_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "resource_audience_unique" ON "resource_audience" USING btree ("resource_id","coachee_id");--> statement-breakpoint
CREATE INDEX "resources_coach_idx" ON "resources" USING btree ("coach_id");