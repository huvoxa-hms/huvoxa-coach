CREATE TABLE "rehearsals" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"coach_id" text NOT NULL,
	"persona_name" text NOT NULL,
	"scenario" text NOT NULL,
	"mood" text DEFAULT 'neutral' NOT NULL,
	"voice" text DEFAULT 'marin' NOT NULL,
	"max_minutes" integer DEFAULT 10 NOT NULL,
	"status" text DEFAULT 'offered' NOT NULL,
	"consent_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"seconds" integer,
	"summary_enc" text,
	"summary_shared_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "rehearsals" ADD CONSTRAINT "rehearsals_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rehearsals" ADD CONSTRAINT "rehearsals_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rehearsals_coachee_idx" ON "rehearsals" USING btree ("coachee_id");