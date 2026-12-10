CREATE TABLE "storage_connections" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"org_id" text,
	"endpoint" text NOT NULL,
	"region" text DEFAULT 'auto' NOT NULL,
	"bucket" text NOT NULL,
	"access_key_enc" text NOT NULL,
	"secret_enc" text NOT NULL,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "storage_connections" ADD CONSTRAINT "storage_connections_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "storage_connections_coach_idx" ON "storage_connections" USING btree ("coach_id");