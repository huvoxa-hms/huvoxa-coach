CREATE TYPE "public"."ai_mode" AS ENUM('byok', 'managed');--> statement-breakpoint
CREATE TYPE "public"."consent_kind" AS ENUM('recording', 'ai_use', 'supervisor_share', 'voice_profile');--> statement-breakpoint
CREATE TYPE "public"."entity_kind" AS ENUM('person', 'organisation', 'place', 'role', 'other');--> statement-breakpoint
CREATE TYPE "public"."framework_status" AS ENUM('draft', 'in_review', 'approved');--> statement-breakpoint
CREATE TYPE "public"."layer" AS ENUM('relationship', 'insight', 'change', 'transfer');--> statement-breakpoint
CREATE TYPE "public"."missed_kind" AS ENUM('question', 'opening', 'commitment', 'boundary', 'other');--> statement-breakpoint
CREATE TYPE "public"."recording_status" AS ENUM('awaiting_upload', 'uploaded', 'transcribing', 'transcribed', 'deleted', 'failed');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('coach', 'supervisor', 'admin');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('planned', 'briefed', 'consented', 'recording', 'processing', 'awaiting_approval', 'analysed', 'closed', 'notes_only');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"session_id" text,
	"purpose" text NOT NULL,
	"input_class" text NOT NULL,
	"deid_run_id" text,
	"mode" "ai_mode" NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"input_hash" text NOT NULL,
	"tokens_in" integer,
	"tokens_out" integer,
	"credits_charged" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'ok' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_requests_text_needs_deid_run" CHECK ("ai_requests"."input_class" <> 'deidentified_text' or "ai_requests"."deid_run_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "assessment_frameworks" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"assessment_id" text NOT NULL,
	"owner_coach_id" text,
	"name" text NOT NULL,
	"status" "framework_status" DEFAULT 'draft' NOT NULL,
	"definition" jsonb NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assessment_licences" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"assessment_id" text NOT NULL,
	"statement_version" text NOT NULL,
	"confirmed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "assessment_results" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"assessment_id" text NOT NULL,
	"plugin_version" text NOT NULL,
	"imported_by" text NOT NULL,
	"source_hash" text NOT NULL,
	"scores" jsonb NOT NULL,
	"validation" jsonb NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_id" text,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text,
	"coachee_id" text,
	"ip" text,
	"meta" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "breach_events" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"detected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"description" text NOT NULL,
	"affected_coach_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"coaches_notified_at" timestamp with time zone,
	"status" text DEFAULT 'open' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "briefings" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"session_id" text NOT NULL,
	"content" jsonb NOT NULL,
	"coach_notes" text,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "briefings_session_id_unique" UNIQUE("session_id")
);
--> statement-breakpoint
CREATE TABLE "coach_invites" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"email" text NOT NULL,
	"invited_by" text NOT NULL,
	"starting_credits" integer DEFAULT 0 NOT NULL,
	"used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coach_invites_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "coach_profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"role" "role" DEFAULT 'coach' NOT NULL,
	"ai_mode" "ai_mode" DEFAULT 'managed' NOT NULL,
	"ai_provider" text DEFAULT 'anthropic' NOT NULL,
	"ai_model" text,
	"ai_key_enc" text,
	"ai_key_last4" text,
	"credits_balance" integer DEFAULT 0 NOT NULL,
	"registration_accepted_at" timestamp with time zone,
	"agreement_version" text,
	"ethics_acknowledged_at" timestamp with time zone,
	"not_safety_tool_acknowledged_at" timestamp with time zone,
	"standards" jsonb DEFAULT '["ICF"]'::jsonb NOT NULL,
	"hpcsa_registered" boolean DEFAULT false NOT NULL,
	"suspended_at" timestamp with time zone,
	"ai_terms_confirmed_at" timestamp with time zone,
	"ai_terms_provider" text,
	"storage_mode" text DEFAULT 'managed' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coachee_access" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"coach_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coachee_access_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "coachee_feedback" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"session_id" text NOT NULL,
	"coachee_id" text NOT NULL,
	"text_enc" text NOT NULL,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coachee_feedback_session_id_unique" UNIQUE("session_id")
);
--> statement-breakpoint
CREATE TABLE "coachee_notes" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"kind" text DEFAULT 'note' NOT NULL,
	"text_enc" text NOT NULL,
	"shared_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coachee_tips" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"coach_id" text NOT NULL,
	"session_id" text,
	"source_note_id" text,
	"kind" text DEFAULT 'tip' NOT NULL,
	"text_enc" text NOT NULL,
	"release_on" timestamp with time zone NOT NULL,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coachees" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"label" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"contract_agreed_at" timestamp with time zone,
	"drivers_explored_at" timestamp with time zone,
	"supervisor_share_declined_at" timestamp with time zone,
	"coaching_model" text DEFAULT 'huvoxa' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deletion_requested_at" timestamp with time zone,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "commitments" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"session_id" text,
	"trigger" text NOT NULL,
	"action" text NOT NULL,
	"fallback" text,
	"due_on" timestamp with time zone,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consent_invites" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"coach_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"opened_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consent_invites_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "consents" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"coach_id" text NOT NULL,
	"session_id" text,
	"kind" "consent_kind" NOT NULL,
	"form_version" text NOT NULL,
	"method" text DEFAULT 'in_room' NOT NULL,
	"text_hash" text NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"withdrawn_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "credit_ledger" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"delta" integer NOT NULL,
	"reason" text NOT NULL,
	"by_user" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "custom_assessments" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"name" text NOT NULL,
	"publisher" text DEFAULT '' NOT NULL,
	"scales" jsonb NOT NULL,
	"licence_confirmed_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "debriefs" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"session_id" text NOT NULL,
	"summary" text NOT NULL,
	"layer_coverage" jsonb NOT NULL,
	"question_coverage" jsonb NOT NULL,
	"missed_opportunities" jsonb NOT NULL,
	"goal_quality" jsonb NOT NULL,
	"coach_feedback" jsonb NOT NULL,
	"boundary_flags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"risk_flags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"next_focus" jsonb NOT NULL,
	"coach_metrics" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"model" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "debriefs_session_id_unique" UNIQUE("session_id")
);
--> statement-breakpoint
CREATE TABLE "deid_runs" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"session_id" text NOT NULL,
	"status" text DEFAULT 'pending_review' NOT NULL,
	"draft_enc" text,
	"output_hash" text DEFAULT '' NOT NULL,
	"replacements" integer NOT NULL,
	"flagged_for_review" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"approved_by" text,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "deletion_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"coach_id" text NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"result" jsonb
);
--> statement-breakpoint
CREATE TABLE "experiment_checkins" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"commitment_id" text NOT NULL,
	"coachee_id" text NOT NULL,
	"outcome" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "framework_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"assessment_id" text,
	"tool_name" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goals" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"text" text NOT NULL,
	"evidence_behaviour" text,
	"evidence_perception" text,
	"evidence_impact" text,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"kind" text NOT NULL,
	"coach_id" text NOT NULL,
	"session_id" text,
	"status" text DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"run_after" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "missed_items" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"source_session_id" text NOT NULL,
	"kind" "missed_kind" NOT NULL,
	"text" text NOT NULL,
	"resolved_in_session_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"paypal_order_id" text NOT NULL,
	"pack_id" text NOT NULL,
	"credits" integer NOT NULL,
	"amount_minor" integer NOT NULL,
	"currency" text NOT NULL,
	"status" text DEFAULT 'created' NOT NULL,
	"capture_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "payments_paypal_order_id_unique" UNIQUE("paypal_order_id")
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"last_sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_subscriptions_endpoint_unique" UNIQUE("endpoint")
);
--> statement-breakpoint
CREATE TABLE "question_prefs" (
	"coach_id" text NOT NULL,
	"question_id" text NOT NULL,
	"hidden" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "questions" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"layer" "layer" NOT NULL,
	"checkpoint" text NOT NULL,
	"text" text NOT NULL,
	"intent" text NOT NULL,
	"owner_coach_id" text,
	"seed" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recordings" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"session_id" text NOT NULL,
	"r2_key" text NOT NULL,
	"status" "recording_status" DEFAULT 'awaiting_upload' NOT NULL,
	"bytes" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"delete_due_at" timestamp with time zone DEFAULT now() + interval '24 hours' NOT NULL,
	"deleted_at" timestamp with time zone,
	"deletion_log" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"coachee_id" text NOT NULL,
	"number" integer NOT NULL,
	"status" "session_status" DEFAULT 'planned' NOT NULL,
	"current_layer" "layer",
	"layer_overridden" boolean DEFAULT false NOT NULL,
	"consent_id" text,
	"scheduled_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"live_tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_consent_before_recording" CHECK ("sessions"."status" in ('planned','briefed','notes_only') or "sessions"."consent_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "supervisor_invites" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"email" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"supervisor_id" text,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supervisor_invites_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "supervisor_shares" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coach_id" text NOT NULL,
	"supervisor_id" text NOT NULL,
	"coachee_id" text NOT NULL,
	"session_id" text,
	"items" jsonb NOT NULL,
	"warning_confirmed_at" timestamp with time zone NOT NULL,
	"shared_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "transcripts" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"session_id" text NOT NULL,
	"raw_enc" text,
	"raw_purged_at" timestamp with time zone,
	"segments" jsonb,
	"speaker_labels_confirmed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transcripts_session_id_unique" UNIQUE("session_id")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "vault_entities" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"coachee_id" text NOT NULL,
	"kind" "entity_kind" NOT NULL,
	"value_enc" text NOT NULL,
	"label" text NOT NULL,
	"aliases_enc" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "voice_profiles" (
	"coach_id" text PRIMARY KEY NOT NULL,
	"embedding_enc" text NOT NULL,
	"consented_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_requests" ADD CONSTRAINT "ai_requests_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_requests" ADD CONSTRAINT "ai_requests_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_requests" ADD CONSTRAINT "ai_requests_deid_run_id_deid_runs_id_fk" FOREIGN KEY ("deid_run_id") REFERENCES "public"."deid_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_frameworks" ADD CONSTRAINT "assessment_frameworks_owner_coach_id_user_id_fk" FOREIGN KEY ("owner_coach_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_licences" ADD CONSTRAINT "assessment_licences_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_results" ADD CONSTRAINT "assessment_results_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_results" ADD CONSTRAINT "assessment_results_imported_by_user_id_fk" FOREIGN KEY ("imported_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "briefings" ADD CONSTRAINT "briefings_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coach_profiles" ADD CONSTRAINT "coach_profiles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coachee_access" ADD CONSTRAINT "coachee_access_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coachee_access" ADD CONSTRAINT "coachee_access_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coachee_feedback" ADD CONSTRAINT "coachee_feedback_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coachee_feedback" ADD CONSTRAINT "coachee_feedback_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coachee_notes" ADD CONSTRAINT "coachee_notes_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coachee_tips" ADD CONSTRAINT "coachee_tips_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coachee_tips" ADD CONSTRAINT "coachee_tips_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coachee_tips" ADD CONSTRAINT "coachee_tips_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coachee_tips" ADD CONSTRAINT "coachee_tips_source_note_id_coachee_notes_id_fk" FOREIGN KEY ("source_note_id") REFERENCES "public"."coachee_notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coachees" ADD CONSTRAINT "coachees_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commitments" ADD CONSTRAINT "commitments_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commitments" ADD CONSTRAINT "commitments_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_invites" ADD CONSTRAINT "consent_invites_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_invites" ADD CONSTRAINT "consent_invites_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_ledger" ADD CONSTRAINT "credit_ledger_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_assessments" ADD CONSTRAINT "custom_assessments_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debriefs" ADD CONSTRAINT "debriefs_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deid_runs" ADD CONSTRAINT "deid_runs_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "experiment_checkins" ADD CONSTRAINT "experiment_checkins_commitment_id_commitments_id_fk" FOREIGN KEY ("commitment_id") REFERENCES "public"."commitments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "experiment_checkins" ADD CONSTRAINT "experiment_checkins_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "framework_requests" ADD CONSTRAINT "framework_requests_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "missed_items" ADD CONSTRAINT "missed_items_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "missed_items" ADD CONSTRAINT "missed_items_source_session_id_sessions_id_fk" FOREIGN KEY ("source_session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_prefs" ADD CONSTRAINT "question_prefs_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_prefs" ADD CONSTRAINT "question_prefs_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_owner_coach_id_user_id_fk" FOREIGN KEY ("owner_coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recordings" ADD CONSTRAINT "recordings_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supervisor_invites" ADD CONSTRAINT "supervisor_invites_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supervisor_invites" ADD CONSTRAINT "supervisor_invites_supervisor_id_user_id_fk" FOREIGN KEY ("supervisor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supervisor_shares" ADD CONSTRAINT "supervisor_shares_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supervisor_shares" ADD CONSTRAINT "supervisor_shares_supervisor_id_user_id_fk" FOREIGN KEY ("supervisor_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supervisor_shares" ADD CONSTRAINT "supervisor_shares_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supervisor_shares" ADD CONSTRAINT "supervisor_shares_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transcripts" ADD CONSTRAINT "transcripts_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vault_entities" ADD CONSTRAINT "vault_entities_coachee_id_coachees_id_fk" FOREIGN KEY ("coachee_id") REFERENCES "public"."coachees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_profiles" ADD CONSTRAINT "voice_profiles_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "assessment_licences_coach_assessment" ON "assessment_licences" USING btree ("coach_id","assessment_id");--> statement-breakpoint
CREATE INDEX "audit_coachee_idx" ON "audit_log" USING btree ("coachee_id");--> statement-breakpoint
CREATE INDEX "audit_actor_idx" ON "audit_log" USING btree ("actor_id","at");--> statement-breakpoint
CREATE INDEX "coachee_notes_coachee_idx" ON "coachee_notes" USING btree ("coachee_id");--> statement-breakpoint
CREATE INDEX "coachees_coach_idx" ON "coachees" USING btree ("coach_id");--> statement-breakpoint
CREATE UNIQUE INDEX "coachees_label_per_coach" ON "coachees" USING btree ("coach_id","label");--> statement-breakpoint
CREATE INDEX "consents_coachee_idx" ON "consents" USING btree ("coachee_id");--> statement-breakpoint
CREATE INDEX "credit_ledger_coach_idx" ON "credit_ledger" USING btree ("coach_id");--> statement-breakpoint
CREATE INDEX "jobs_due_idx" ON "jobs" USING btree ("status","run_after");--> statement-breakpoint
CREATE INDEX "missed_open_idx" ON "missed_items" USING btree ("coachee_id","resolved_in_session_id");--> statement-breakpoint
CREATE INDEX "payments_coach_idx" ON "payments" USING btree ("coach_id");--> statement-breakpoint
CREATE UNIQUE INDEX "question_prefs_unique" ON "question_prefs" USING btree ("coach_id","question_id");--> statement-breakpoint
CREATE INDEX "questions_layer_idx" ON "questions" USING btree ("layer");--> statement-breakpoint
CREATE INDEX "recordings_due_idx" ON "recordings" USING btree ("delete_due_at");--> statement-breakpoint
CREATE INDEX "sessions_coachee_idx" ON "sessions" USING btree ("coachee_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_number_per_coachee" ON "sessions" USING btree ("coachee_id","number");--> statement-breakpoint
CREATE UNIQUE INDEX "vault_label_per_coachee" ON "vault_entities" USING btree ("coachee_id","label");