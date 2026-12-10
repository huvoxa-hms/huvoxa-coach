CREATE TABLE "custom_coaching_models" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"org_id" text,
	"name" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"stages" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "custom_coaching_models" ADD CONSTRAINT "custom_coaching_models_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "custom_coaching_models_coach_idx" ON "custom_coaching_models" USING btree ("coach_id");