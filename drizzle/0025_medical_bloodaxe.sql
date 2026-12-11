CREATE TABLE "session_feedback" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"month" text NOT NULL,
	"ratings" jsonb NOT NULL,
	"helped" jsonb NOT NULL,
	"try_more" jsonb NOT NULL,
	"batch_id" text,
	"released_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "session_feedback_receipts" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"session_id" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "session_feedback" ADD CONSTRAINT "session_feedback_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_feedback_receipts" ADD CONSTRAINT "session_feedback_receipts_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_feedback_receipts" ADD CONSTRAINT "session_feedback_receipts_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "session_feedback_coach_idx" ON "session_feedback" USING btree ("coach_id");--> statement-breakpoint
CREATE UNIQUE INDEX "session_feedback_receipt_uq" ON "session_feedback_receipts" USING btree ("coachee_id","session_id");