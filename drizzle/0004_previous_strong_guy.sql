CREATE TABLE "competency_frameworks" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"name" text NOT NULL,
	"competencies" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "competency_ratings" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"session_id" text NOT NULL,
	"framework_id" text NOT NULL,
	"competency_key" text NOT NULL,
	"rating" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "competency_frameworks" ADD CONSTRAINT "competency_frameworks_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competency_ratings" ADD CONSTRAINT "competency_ratings_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competency_ratings" ADD CONSTRAINT "competency_ratings_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "competency_frameworks_coach_idx" ON "competency_frameworks" USING btree ("coach_id");--> statement-breakpoint
CREATE UNIQUE INDEX "competency_ratings_unique" ON "competency_ratings" USING btree ("session_id","framework_id","competency_key");--> statement-breakpoint
CREATE INDEX "competency_ratings_coach_idx" ON "competency_ratings" USING btree ("coach_id","framework_id");