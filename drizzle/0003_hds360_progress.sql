CREATE TABLE "coachee_activities" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"coach_id" text NOT NULL,
	"activity_id" text NOT NULL,
	"due_on" timestamp with time zone,
	"status" text DEFAULT 'assigned' NOT NULL,
	"reflection_enc" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"done_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "goal_ratings" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"rating" integer NOT NULL,
	"source" text DEFAULT 'coachee' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "threesixty_raters" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"round_id" text NOT NULL,
	"rater_group" text NOT NULL,
	"token_hash" text NOT NULL,
	"token_enc" text NOT NULL,
	"label_enc" text,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "threesixty_raters_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "threesixty_responses" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"rater_id" text NOT NULL,
	"item_key" text NOT NULL,
	"value" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "threesixty_rounds" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"coach_id" text NOT NULL,
	"title" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "coachee_activities" ADD CONSTRAINT "coachee_activities_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coachee_activities" ADD CONSTRAINT "coachee_activities_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_ratings" ADD CONSTRAINT "goal_ratings_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "threesixty_raters" ADD CONSTRAINT "threesixty_raters_round_id_threesixty_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."threesixty_rounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "threesixty_responses" ADD CONSTRAINT "threesixty_responses_rater_id_threesixty_raters_id_fk" FOREIGN KEY ("rater_id") REFERENCES "public"."threesixty_raters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "threesixty_rounds" ADD CONSTRAINT "threesixty_rounds_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "threesixty_rounds" ADD CONSTRAINT "threesixty_rounds_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "goal_ratings_coachee_idx" ON "goal_ratings" USING btree ("coachee_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "threesixty_responses_unique" ON "threesixty_responses" USING btree ("rater_id","item_key");