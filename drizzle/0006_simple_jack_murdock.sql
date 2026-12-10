CREATE TABLE "coach_messages" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"coach_id" text NOT NULL,
	"sender" text NOT NULL,
	"body_enc" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "coach_messages" ADD CONSTRAINT "coach_messages_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coach_messages" ADD CONSTRAINT "coach_messages_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "coach_messages_coachee_idx" ON "coach_messages" USING btree ("coachee_id","created_at");