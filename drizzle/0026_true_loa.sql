CREATE TABLE "session_feedback_writeups" (
	"batch_id" text PRIMARY KEY NOT NULL,
	"coach_id" text NOT NULL,
	"text_enc" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "session_feedback" ADD COLUMN "comment_enc" text;--> statement-breakpoint
ALTER TABLE "session_feedback_writeups" ADD CONSTRAINT "session_feedback_writeups_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;