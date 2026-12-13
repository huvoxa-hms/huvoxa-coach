/**
 * Huvoxa Coach database schema (PostgreSQL).
 *
 * Spec alignment (section numbers refer to the Product Specification):
 *  - s9/s17  Identity lives only in `vault_entities` (encrypted), apart from all analysis tables.
 *  - s5      A session cannot reach a recording status without a consent row (CHECK constraint).
 *  - s17     `recordings` holds metadata only. Audio is never stored in the database.
 *  - s9      Every AI request is logged and, for session content, tied to an approved de-identification run.
 *  - s9      `audit_log` is append-only (trigger in drizzle/0001_immutable_audit.sql).
 *  - s19     `supervisor_shares` records every share item by item.
 *  - s24     `voice_profiles` holds the coach's voice profile (biometric), encrypted, with its own consent.
 *
 * Columns ending in `_enc` hold AES-256-GCM envelopes produced by src/lib/security/crypto.ts.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  bigint,
} from "drizzle-orm/pg-core";

const id = () => text("id").primaryKey().default(sql`gen_random_uuid()::text`);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/* ---------- Authentication (Better Auth core tables) ---------- */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Passkeys (Face ID, fingerprint, device PIN) for signing in without a password. Table shape is Better Auth's passkey plug-in. */
export const passkey = pgTable("passkey", {
  id: text("id").primaryKey(),
  name: text("name"),
  publicKey: text("public_key").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  credentialID: text("credential_id").notNull(),
  counter: integer("counter").notNull(),
  deviceType: text("device_type").notNull(),
  backedUp: boolean("backed_up").notNull(),
  transports: text("transports"),
  createdAt: timestamp("created_at", { withTimezone: true }),
  aaguid: text("aaguid"),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ---------- Enums ---------- */

export const roleEnum = pgEnum("role", ["coach", "supervisor", "admin"]);
export const aiModeEnum = pgEnum("ai_mode", ["byok", "managed"]);
export const sessionStatusEnum = pgEnum("session_status", [
  "planned",
  "briefed",
  "consented",
  "recording",
  "processing",
  "awaiting_approval",
  "analysed",
  "closed",
  "notes_only",
]);
export const recordingStatusEnum = pgEnum("recording_status", [
  "awaiting_upload",
  "uploaded",
  "transcribing",
  "transcribed",
  "deleted",
  "failed",
]);
export const consentKindEnum = pgEnum("consent_kind", ["recording", "ai_use", "supervisor_share", "voice_profile"]);
export const layerEnum = pgEnum("layer", ["relationship", "insight", "change", "transfer"]);
export const entityKindEnum = pgEnum("entity_kind", ["person", "organisation", "place", "role", "other"]);
export const frameworkStatusEnum = pgEnum("framework_status", ["draft", "in_review", "approved"]);
export const missedKindEnum = pgEnum("missed_kind", ["question", "opening", "commitment", "boundary", "other"]);

/* ---------- Coaches ---------- */

export const coachProfiles = pgTable("coach_profiles", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  role: roleEnum("role").notNull().default("coach"),
  aiMode: aiModeEnum("ai_mode").notNull().default("managed"),
  aiProvider: text("ai_provider").notNull().default("anthropic"),
  aiModel: text("ai_model"),
  aiKeyEnc: text("ai_key_enc"), // coach's own API key, encrypted, never shown in full
  aiKeyLast4: text("ai_key_last4"),
  creditsBalance: integer("credits_balance").notNull().default(0),
  weeklyAiReview: boolean("weekly_ai_review").notNull().default(false), // AI reviews coachee activity and finds resources each week
  registrationAcceptedAt: timestamp("registration_accepted_at", { withTimezone: true }),
  agreementVersion: text("agreement_version"),
  ethicsAcknowledgedAt: timestamp("ethics_acknowledged_at", { withTimezone: true }),
  notSafetyToolAcknowledgedAt: timestamp("not_safety_tool_acknowledged_at", { withTimezone: true }),
  standards: jsonb("standards").$type<string[]>().notNull().default(sql`'["ICF"]'::jsonb`),
  hpcsaRegistered: boolean("hpcsa_registered").notNull().default(false),
  suspendedAt: timestamp("suspended_at", { withTimezone: true }),
  aiTermsConfirmedAt: timestamp("ai_terms_confirmed_at", { withTimezone: true }),
  aiTermsProvider: text("ai_terms_provider"),
  storageMode: text("storage_mode").notNull().default("managed"), // managed | byo (phase 2)
  /** How the coachee app looks for this coach: a practice name, one colour from a fixed set and a short welcome line. */
  brandName: text("brand_name"),
  brandColour: text("brand_colour"),
  brandWelcome: text("brand_welcome"),
  /** A small logo (PNG or JPEG), encrypted like other stored images. */
  brandLogoEnc: text("brand_logo_enc"),
  createdAt: createdAt(),
});

/** A coach confirms, per assessment, that they hold the licence. The app never checks the licence itself. */
export const assessmentLicences = pgTable(
  "assessment_licences",
  {
    id: id(),
    coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    assessmentId: text("assessment_id").notNull(),
    statementVersion: text("statement_version").notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("assessment_licences_coach_assessment").on(t.coachId, t.assessmentId)],
);

/** Voice profile for coach/coachee separation (spec s24). Biometric: encrypted, own consent, deletable. */
export const voiceProfiles = pgTable("voice_profiles", {
  coachId: text("coach_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  embeddingEnc: text("embedding_enc").notNull(),
  consentedAt: timestamp("consented_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

/* ---------- Coachees and the identity vault ---------- */

/** Holds NO identifying data. Only a neutral label such as "Coachee A". */
export const coachees = pgTable(
  "coachees",
  {
    id: id(),
    coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    /** Who an invoice is addressed to (name, details, email, tax number). Optional. Encrypted JSON. */
    invoiceToEnc: text("invoice_to_enc"),
    /** The coach switches this on when the coachee pays directly; only then does the coachee see invoice details in their app. */
    invoicingEnabled: boolean("invoicing_enabled").notNull().default(false),
    /** How the coachee likes to be greeted. Set by the coachee in their app. */
    preferredName: text("preferred_name"),
    status: text("status").notNull().default("active"),
    /** Set by the coach. They drive the proposed "current layer" (spec s25). */
    contractAgreedAt: timestamp("contract_agreed_at", { withTimezone: true }),
    driversExploredAt: timestamp("drivers_explored_at", { withTimezone: true }),
    /** The coachee said no to supervision sharing (spec s19). Nothing can be shared while this is set. */
    supervisorShareDeclinedAt: timestamp("supervisor_share_declined_at", { withTimezone: true }),
    /** Coaching model lens (spec s20). "huvoxa" means the four layers alone. */
    coachingModel: text("coaching_model").notNull().default("huvoxa"),
    /** What the engagement is about (leadership, executive, career...). See src/lib/model/coaching-types.ts. */
    coachingType: text("coaching_type"),
    /** Their role, so examples and impact can be made specific. Level is one of src/lib/model/job-levels.ts. */
    jobTitle: text("job_title"),
    jobLevel: text("job_level"),
    /** An AI-built plan waiting for the coach to accept (goal, success evidence, type, model). Cleared on accept. */
    planDraft: jsonb("plan_draft").$type<Record<string, unknown>>(),
    /** The coachee's own photo, small JPEG, encrypted. Shown only to their coach. */
    photoEnc: text("photo_enc"),
    /** Standing practice access (voice rehearsal): the coach switches it on, sets limits and up to five scenarios. The coachee agrees once. */
    practiceEnabled: boolean("practice_enabled").notNull().default(false),
    practiceWeekly: integer("practice_weekly").notNull().default(3),
    practiceMinutes: integer("practice_minutes").notNull().default(10),
    practiceScenarios: jsonb("practice_scenarios").$type<{ id: string; personaName: string; scenario: string; mood: string; voice: string }[]>().notNull().default(sql`'[]'::jsonb`),
    practiceConsentAt: timestamp("practice_consent_at", { withTimezone: true }),
    practiceConsentVersion: integer("practice_consent_version").notNull().default(0),
    createdAt: createdAt(),
    deletionRequestedAt: timestamp("deletion_requested_at", { withTimezone: true }),
    /** requested | in_progress. Approval deletes everything and leaves only a receipt (deletion_receipts). */
    dataRequestStatus: text("data_request_status"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("coachees_coach_idx").on(t.coachId), uniqueIndex("coachees_label_per_coach").on(t.coachId, t.label)],
);

/**
 * The identity vault. Every real name, company, place, role or other identifier that must be replaced
 * before text reaches the AI. `valueEnc` is encrypted. `label` is the neutral replacement.
 */
export const vaultEntities = pgTable(
  "vault_entities",
  {
    id: id(),
    coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
    kind: entityKindEnum("kind").notNull(),
    valueEnc: text("value_enc").notNull(),
    label: text("label").notNull(),
    aliasesEnc: text("aliases_enc"), // encrypted JSON array of variants (first name, nickname)
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("vault_label_per_coachee").on(t.coacheeId, t.label)],
);

/* ---------- Goals, assessments ---------- */

export const goals = pgTable("goals", {
  id: id(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  evidenceBehaviour: text("evidence_behaviour"),
  evidencePerception: text("evidence_perception"),
  evidenceImpact: text("evidence_impact"),
  /** Where the coachee starts, in the coach's words (encrypted), and when the coach will review change. */
  baselineEnc: text("baseline_enc"),
  /** The one number tracked for this goal, e.g. "Days to close". The coachee reports it in check-ins. */
  measureLabel: text("measure_label"),
  reviewOn: timestamp("review_on", { withTimezone: true }),
  status: text("status").notNull().default("active"),
  createdAt: createdAt(),
});

/** What a coachee commits to after reading a result. The free text may name people, so it is stored encrypted. */
export const walkthroughPlans = pgTable("walkthrough_plans", {
  id: id(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  assessmentId: text("assessment_id").notNull(),
  scale: text("scale").notNull(),
  scoreFrom: integer("score_from").notNull(),
  aim: integer("aim").notNull(),
  checkIn: text("check_in"),
  planEnc: text("plan_enc").notNull(),
  status: text("status").notNull().default("active"),
  createdAt: createdAt(),
});

export const assessmentResults = pgTable("assessment_results", {
  id: id(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  assessmentId: text("assessment_id").notNull(),
  pluginVersion: text("plugin_version").notNull(),
  importedBy: text("imported_by").notNull().references(() => user.id),
  sourceHash: text("source_hash").notNull(),
  /** Which round this is: "Before coaching", "After coaching", or anything the coach types. The same tool can be done many times. */
  label: text("label"),
  scores: jsonb("scores").$type<Record<string, number>>().notNull(),
  validation: jsonb("validation").$type<{ ok: boolean; issues: string[] }>().notNull(),
  importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
  /** Set when the coach chooses to show this result in the coachee's own app. The coach can withdraw it again. */
  sharedWithCoacheeAt: timestamp("shared_with_coachee_at", { withTimezone: true }),
});

/** Coach-added assessments wait here until a qualified person approves the interpretation framework (spec s20). */
export const assessmentFrameworks = pgTable("assessment_frameworks", {
  id: id(),
  assessmentId: text("assessment_id").notNull(),
  ownerCoachId: text("owner_coach_id").references(() => user.id),
  name: text("name").notNull(),
  status: frameworkStatusEnum("status").notNull().default("draft"),
  definition: jsonb("definition").notNull(),
  reviewedBy: text("reviewed_by"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/* ---------- Question library (spec s25) ---------- */

export const questions = pgTable(
  "questions",
  {
    id: id(),
    layer: layerEnum("layer").notNull(),
    checkpoint: text("checkpoint").notNull(),
    text: text("text").notNull(),
    intent: text("intent").notNull(),
    ownerCoachId: text("owner_coach_id").references(() => user.id, { onDelete: "cascade" }),
    seed: boolean("seed").notNull().default(false),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("questions_layer_idx").on(t.layer)],
);

/* ---------- Sessions, consent, recordings ---------- */

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    /** Billing (coach's own business). The price is set by the coach per session. */
    billable: boolean("billable").notNull().default(false),
    amountCents: integer("amount_cents"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    invoiceId: text("invoice_id"),
    status: sessionStatusEnum("status").notNull().default("planned"),
    currentLayer: layerEnum("current_layer"),
    layerOverridden: boolean("layer_overridden").notNull().default(false),
    consentId: text("consent_id"),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    /** Booking details. The time is stored in UTC; "timezone" is the zone the coach booked it in, used to show it back. */
    durationMinutes: integer("duration_minutes").notNull().default(60),
    place: text("place"),
    timezone: text("timezone").notNull().default("Asia/Dubai"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    liveTags: jsonb("live_tags").$type<{ atSeconds: number; tag: string }[]>().notNull().default(sql`'[]'::jsonb`),
    createdAt: createdAt(),
  },
  (t) => [
    index("sessions_coachee_idx").on(t.coacheeId),
    uniqueIndex("sessions_number_per_coachee").on(t.coacheeId, t.number),
    // s5: nothing can be recorded or processed without a stored consent.
    check(
      "sessions_consent_before_recording",
      sql`${t.status} in ('planned','briefed','notes_only') or ${t.consentId} is not null`,
    ),
  ],
);

export const consents = pgTable(
  "consents",
  {
    id: id(),
    coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
    coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    sessionId: text("session_id"),
    kind: consentKindEnum("kind").notNull(),
    formVersion: text("form_version").notNull(),
    method: text("method").notNull().default("in_room"),
    textHash: text("text_hash").notNull(),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
  },
  (t) => [index("consents_coachee_idx").on(t.coacheeId)],
);

/** Metadata only. The audio object lives briefly in R2 and is deleted right after transcription (spec s17). */
export const recordings = pgTable(
  "recordings",
  {
    id: id(),
    sessionId: text("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
    r2Key: text("r2_key").notNull(),
    status: recordingStatusEnum("status").notNull().default("awaiting_upload"),
    bytes: bigint("bytes", { mode: "number" }),
    createdAt: createdAt(),
    /** Backstop: a failed job must still be deleted within 24 hours. */
    deleteDueAt: timestamp("delete_due_at", { withTimezone: true })
      .notNull()
      .default(sql`now() + interval '24 hours'`),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletionLog: jsonb("deletion_log").$type<{ at: string; by: string; result: string }[]>().notNull().default(sql`'[]'::jsonb`),
  },
  (t) => [index("recordings_due_idx").on(t.deleteDueAt)],
);

export const transcripts = pgTable("transcripts", {
  id: id(),
  sessionId: text("session_id").notNull().unique().references(() => sessions.id, { onDelete: "cascade" }),
  /** Raw transcript, encrypted. Purged once analysis is done. */
  rawEnc: text("raw_enc"),
  rawPurgedAt: timestamp("raw_purged_at", { withTimezone: true }),
  /** De-identified transcript, kept so feedback can be checked against evidence. */
  segments: jsonb("segments").$type<{ speaker: "coach" | "coachee" | "unknown"; startSec: number; text: string }[]>(),
  speakerLabelsConfirmed: boolean("speaker_labels_confirmed").notNull().default(false),
  createdAt: createdAt(),
});

/** One run of the de-identification layer. The coach previews and approves before anything goes to the AI. */
export const deidRuns = pgTable("deid_runs", {
  id: id(),
  sessionId: text("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("pending_review"), // pending_review | approved | rejected
  /** The reviewable draft (still contains any flagged, unreplaced words), encrypted. Removed once approved. */
  draftEnc: text("draft_enc"),
  /** Hash of the final approved text. Set at approval; the AI gateway checks it matches what is sent. */
  outputHash: text("output_hash").notNull().default(""),
  replacements: integer("replacements").notNull(),
  flaggedForReview: jsonb("flagged_for_review").$type<{ start: number; end: number; reason: string }[]>().notNull().default(sql`'[]'::jsonb`),
  approvedBy: text("approved_by"),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/* ---------- Briefing, debrief, carry-over ---------- */

export const briefings = pgTable("briefings", {
  id: id(),
  sessionId: text("session_id").notNull().unique().references(() => sessions.id, { onDelete: "cascade" }),
  content: jsonb("content").notNull(),
  coachNotes: text("coach_notes"),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const debriefs = pgTable("debriefs", {
  id: id(),
  sessionId: text("session_id").notNull().unique().references(() => sessions.id, { onDelete: "cascade" }),
  summary: text("summary").notNull(),
  layerCoverage: jsonb("layer_coverage").notNull(),
  questionCoverage: jsonb("question_coverage").notNull(),
  /** How far each stage of the coachee's chosen coaching model was covered: yes | partly | no. Null for sessions analysed before this existed. */
  stageCoverage: jsonb("stage_coverage").$type<{ id: string; label: string; covered: "yes" | "partly" | "no"; evidenceQuote: string | null; verified: boolean | null }[]>(),
  missedOpportunities: jsonb("missed_opportunities").notNull(),
  goalQuality: jsonb("goal_quality").notNull(),
  coachFeedback: jsonb("coach_feedback").notNull(),
  boundaryFlags: jsonb("boundary_flags").notNull().default(sql`'[]'::jsonb`),
  /** s23: shown to the coach only. The app is not a safety monitor. */
  riskFlags: jsonb("risk_flags").notNull().default(sql`'[]'::jsonb`),
  nextFocus: jsonb("next_focus").notNull(),
  /** Counted by rules from the transcript, not guessed by the AI. */
  coachMetrics: jsonb("coach_metrics").notNull().default(sql`'{}'::jsonb`),
  model: text("model"),
  createdAt: createdAt(),
});

export const commitments = pgTable("commitments", {
  id: id(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  sessionId: text("session_id").references(() => sessions.id, { onDelete: "set null" }),
  trigger: text("trigger").notNull(),
  action: text("action").notNull(),
  fallback: text("fallback"),
  dueOn: timestamp("due_on", { withTimezone: true }),
  status: text("status").notNull().default("open"), // open | kept | not_kept
  createdAt: createdAt(),
});

/** "Nothing identified as missed in the debrief is lost. It becomes the first item in the next briefing." (s3) */
export const missedItems = pgTable(
  "missed_items",
  {
    id: id(),
    coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
    sourceSessionId: text("source_session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
    kind: missedKindEnum("kind").notNull(),
    text: text("text").notNull(),
    resolvedInSessionId: text("resolved_in_session_id"),
    createdAt: createdAt(),
  },
  (t) => [index("missed_open_idx").on(t.coacheeId, t.resolvedInSessionId)],
);

/* ---------- Supervision ---------- */

export const supervisorShares = pgTable("supervisor_shares", {
  id: id(),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  supervisorId: text("supervisor_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  sessionId: text("session_id").references(() => sessions.id, { onDelete: "cascade" }),
  items: jsonb("items").$type<string[]>().notNull(),
  /** Positions of the de-identified transcript segments the coach chose to share (item "extracts"). */
  extracts: jsonb("extracts").$type<number[]>(),
  warningConfirmedAt: timestamp("warning_confirmed_at", { withTimezone: true }).notNull(),
  sharedAt: timestamp("shared_at", { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
});

/* ---------- AI usage, audit, compliance ---------- */

export const aiRequests = pgTable(
  "ai_requests",
  {
    id: id(),
    coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    chargedOrgId: text("charged_org_id"), // set when the team pool paid, not the coach
    sessionId: text("session_id").references(() => sessions.id, { onDelete: "set null" }),
    purpose: text("purpose").notNull(),
    inputClass: text("input_class").notNull(), // deidentified_text | structured_labels
    deidRunId: text("deid_run_id").references(() => deidRuns.id),
    mode: aiModeEnum("mode").notNull(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    inputHash: text("input_hash").notNull(),
    tokensIn: integer("tokens_in"),
    tokensOut: integer("tokens_out"),
    creditsCharged: integer("credits_charged").notNull().default(0),
    status: text("status").notNull().default("ok"),
    createdAt: createdAt(),
  },
  (t) => [
    // Session text may only be sent with an approved de-identification run behind it.
    check("ai_requests_text_needs_deid_run", sql`${t.inputClass} <> 'deidentified_text' or ${t.deidRunId} is not null`),
  ],
);

/** Append-only. See drizzle/0001_immutable_audit.sql. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    actorId: text("actor_id"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    coacheeId: text("coachee_id"),
    ip: text("ip"),
    meta: jsonb("meta").notNull().default(sql`'{}'::jsonb`),
  },
  (t) => [index("audit_coachee_idx").on(t.coacheeId), index("audit_actor_idx").on(t.actorId, t.at)],
);

/** Breach process (spec s22): detect, record, tell the coach (controller) without delay. */
export const breachEvents = pgTable("breach_events", {
  id: id(),
  detectedAt: timestamp("detected_at", { withTimezone: true }).notNull().defaultNow(),
  description: text("description").notNull(),
  affectedCoachIds: jsonb("affected_coach_ids").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  coachesNotifiedAt: timestamp("coaches_notified_at", { withTimezone: true }),
  status: text("status").notNull().default("open"),
});

/** Deletion requests cascade to transcripts, shares and backups (spec s22). */
export const deletionRequests = pgTable("deletion_requests", {
  id: id(),
  coacheeId: text("coachee_id").notNull(),
  coachId: text("coach_id").notNull(),
  requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  /** What was removed, by table, so the coach can show it happened. */
  result: jsonb("result").$type<Record<string, number>>(),
});

/* ---------- Phase 2 and background work ---------- */

/** Background work (spec: processing must not depend on one web request). A cron worker claims and runs these. */
export const jobs = pgTable(
  "jobs",
  {
    id: id(),
    kind: text("kind").notNull(), // process_session
    coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    sessionId: text("session_id").references(() => sessions.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("queued"), // queued | running | done | failed
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    runAfter: timestamp("run_after", { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("jobs_due_idx").on(t.status, t.runAfter)],
);

/** One-time link a coach sends so the coachee can give, review or withdraw consent themselves (spec s18, portal). Only a hash is stored. */
export const consentInvites = pgTable("consent_invites", {
  id: id(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  /** First time the coachee opened the link (for the live "scanned" state on the coach's screen). */
  openedAt: timestamp("opened_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** A coach invites a supervisor by email (spec s19). The supervisor signs the confidentiality agreement on accepting. */
export const supervisorInvites = pgTable("supervisor_invites", {
  id: id(),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  supervisorId: text("supervisor_id").references(() => user.id, { onDelete: "set null" }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** An administrator invites a coach by email. Sign-up is open to invited emails only. Starting credits are applied once, at onboarding. */
export const coachInvites = pgTable("coach_invites", {
  id: id(),
  email: text("email").notNull().unique(),
  invitedBy: text("invited_by").notNull(),
  startingCredits: integer("starting_credits").notNull().default(0),
  usedAt: timestamp("used_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** Every credit grant or adjustment, so the balance can always be explained (spec s10). Usage is in ai_requests. */
export const creditLedger = pgTable(
  "credit_ledger",
  {
    id: id(),
    coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    delta: integer("delta").notNull(),
    reason: text("reason").notNull(),
    byUser: text("by_user").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("credit_ledger_coach_idx").on(t.coachId)],
);

/* ---------- Coachee app (spec s18) ---------- */

/** Private link for the coachee's own phone page. Long-lived, revocable, stored as a hash. */
export const coacheeAccess = pgTable("coachee_access", {
  id: id(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** The coachee's notes and session topics. Encrypted. Private unless the coachee chooses to send it to the coach. */
export const coacheeNotes = pgTable(
  "coachee_notes",
  {
    id: id(),
    coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("note"), // note | topic | reflection
    textEnc: text("text_enc").notNull(),
    sharedAt: timestamp("shared_at", { withTimezone: true }), // null = private
    createdAt: createdAt(),
  },
  (t) => [index("coachee_notes_coachee_idx").on(t.coacheeId)],
);

/** Feedback the coachee may see. The coach writes or edits it and approves it. It never contains the coach's own scores. */
export const coacheeFeedback = pgTable("coachee_feedback", {
  id: id(),
  sessionId: text("session_id").notNull().unique().references(() => sessions.id, { onDelete: "cascade" }),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  textEnc: text("text_enc").notNull(),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/* ---------- Payments (PayPal) ---------- */

/** One row per PayPal order. Credits are added exactly once, when the row moves from "created" to "completed". */
export const payments = pgTable(
  "payments",
  {
    id: id(),
    coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    paypalOrderId: text("paypal_order_id").notNull().unique(),
    packId: text("pack_id").notNull(),
    credits: integer("credits").notNull(),
    orgId: text("org_id"), // set when the owner bought the pack for the team pool
    amountMinor: integer("amount_minor").notNull(), // in cents or the smallest unit of the currency
    currency: text("currency").notNull(),
    status: text("status").notNull().default("created"), // created | completed | failed
    captureId: text("capture_id"),
    createdAt: createdAt(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [index("payments_coach_idx").on(t.coachId)],
);

/* ---------- Question library and open assessment library (spec s20, s26) ---------- */

/** A coach can switch off built-in questions for themselves without changing them for anyone else. */
export const questionPrefs = pgTable(
  "question_prefs",
  {
    coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    questionId: text("question_id").notNull().references(() => questions.id, { onDelete: "cascade" }),
    hidden: boolean("hidden").notNull().default(true),
  },
  (t) => [uniqueIndex("question_prefs_unique").on(t.coachId, t.questionId)],
);

/** An assessment the coach adds themselves (percentile scores per scale). Raw scores only: no AI interpretation until a framework is reviewed and approved. */
export const customAssessments = pgTable("custom_assessments", {
  id: id(),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  publisher: text("publisher").notNull().default(""),
  scales: jsonb("scales").$type<string[]>().notNull(),
  licenceConfirmedAt: timestamp("licence_confirmed_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

/** "If the app does not know a tool, it flags the tool to the app developer" (spec s20). */
export const frameworkRequests = pgTable("framework_requests", {
  id: id(),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  assessmentId: text("assessment_id"),
  toolName: text("tool_name").notNull(),
  note: text("note").notNull().default(""),
  status: text("status").notNull().default("open"), // open | in_progress | done
  createdAt: createdAt(),
});

/** The coachee reports how an experiment went, between sessions (spec s18). Outcome only, so the coach's briefing can show it. */
export const experimentCheckins = pgTable("experiment_checkins", {
  id: id(),
  commitmentId: text("commitment_id").notNull().references(() => commitments.id, { onDelete: "cascade" }),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  outcome: text("outcome").notNull(), // tried | hard (tried, but found it hard) | not_yet
  /** What the coachee wrote: what happened, and what made it hard. Encrypted. */
  happenedEnc: text("happened_enc"),
  /** Who made the decision: me | them | together. */
  decidedBy: text("decided_by"),
  /** The goal's tracked number, as reported at this check-in. */
  measureValue: integer("measure_value"),
  hardEnc: text("hard_enc"),
  createdAt: createdAt(),
});

/**
 * Between-session advice for the coachee (spec s18). The AI drafts, the coach edits and approves, and only then does the
 * coachee see it, on the release day. kind "tip" follows a session; "reflection_reply" answers a coachee's reflection.
 */
export const coacheeTips = pgTable("coachee_tips", {
  id: id(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  sessionId: text("session_id").references(() => sessions.id, { onDelete: "set null" }),
  sourceNoteId: text("source_note_id").references(() => coacheeNotes.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("tip"),
  textEnc: text("text_enc").notNull(),
  releaseOn: timestamp("release_on", { withTimezone: true }).notNull(),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** Browser push subscriptions for reminders. The notification text is generic: it never carries coaching content. */
export const pushSubscriptions = pgTable("push_subscriptions", {
  id: id(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/**
 * Starter questionnaires (needs analysis, working style, readiness, energy). The coach assigns one, the coachee answers
 * on their own page, and the rule-based scores are stored beside the encrypted answers. Free text is encrypted;
 * scores are numbers only. Not a validated test: see src/lib/questionnaires/defs.ts.
 */
export const questionnaireResponses = pgTable("questionnaire_responses", {
  id: id(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  questionnaireId: text("questionnaire_id").notNull(),
  status: text("status").notNull().default("assigned"), // assigned | completed
  answersEnc: text("answers_enc"),
  scores: jsonb("scores"),
  assignedAt: createdAt(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
}, (t) => [index("questionnaire_responses_coachee_idx").on(t.coacheeId, t.assignedAt)]);

/**
 * HDS 360 (observer layer). The coachee does not answer this. Raters (line manager, peers, direct reports) answer 55
 * business-language items by private link, and the coach compares the result with the coachee's own Hogan HDS
 * percentiles (assessment "hogan-hds"). Group means are hidden until a group has enough raters.
 */
export const threesixtyRounds = pgTable("threesixty_rounds", {
  id: id(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  status: text("status").notNull().default("open"), // open | closed
  createdAt: createdAt(),
  closedAt: timestamp("closed_at", { withTimezone: true }),
});

export const threesixtyRaters = pgTable("threesixty_raters", {
  id: id(),
  roundId: text("round_id").notNull().references(() => threesixtyRounds.id, { onDelete: "cascade" }),
  group: text("rater_group").notNull(), // line | peer | direct
  tokenHash: text("token_hash").notNull().unique(),
  tokenEnc: text("token_enc").notNull(),
  labelEnc: text("label_enc"), // the coach's own note on who this is. Never shown in the report.
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const threesixtyResponses = pgTable("threesixty_responses", {
  id: id(),
  raterId: text("rater_id").notNull().references(() => threesixtyRaters.id, { onDelete: "cascade" }),
  itemKey: text("item_key").notNull(),
  value: integer("value").notNull(),
}, (t) => [uniqueIndex("threesixty_responses_unique").on(t.raterId, t.itemKey)]);

/** The coachee's confidence in reaching their goal, 0 to 10, over time (progress tracking). */
export const goalRatings = pgTable("goal_ratings", {
  id: id(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  rating: integer("rating").notNull(),
  source: text("source").notNull().default("coachee"), // coachee | coach
  createdAt: createdAt(),
}, (t) => [index("goal_ratings_coachee_idx").on(t.coacheeId, t.createdAt)]);

/** Between-session activities the coach sets from the activity library. Reflection is encrypted. */
export const coacheeActivities = pgTable("coachee_activities", {
  id: id(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  activityId: text("activity_id").notNull(),
  dueOn: timestamp("due_on", { withTimezone: true }),
  status: text("status").notNull().default("assigned"), // assigned | done
  reflectionEnc: text("reflection_enc"),
  createdAt: createdAt(),
  doneAt: timestamp("done_at", { withTimezone: true }),
});

/** A coach's own competency set (the built-in ones live in code). */
export const competencyFrameworks = pgTable("competency_frameworks", {
  id: id(),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  orgId: text("org_id"), // set when the owner shares the set with the whole team
  competencies: jsonb("competencies").$type<{ key: string; name: string; hint: string }[]>().notNull(),
  createdAt: createdAt(),
}, (t) => [index("competency_frameworks_coach_idx").on(t.coachId)]);

/** The coach's own 1-5 rating of a session on one competency. Private to the coach; holds no coachee content. */
export const competencyRatings = pgTable("competency_ratings", {
  id: id(),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  sessionId: text("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
  frameworkId: text("framework_id").notNull(),
  competencyKey: text("competency_key").notNull(),
  rating: integer("rating").notNull(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("competency_ratings_unique").on(t.sessionId, t.frameworkId, t.competencyKey), index("competency_ratings_coach_idx").on(t.coachId, t.frameworkId)]);

/** A read-only progress link for a sponsor (the person paying or sponsoring). Only made after the coach confirms the coachee agreed. */
export const sponsorLinks = pgTable("sponsor_links", {
  id: id(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  coacheeAgreedAt: timestamp("coachee_agreed_at", { withTimezone: true }),
  /** Sections the coach asked to share, and the ones the coachee approved. Nothing is shown to the sponsor outside "approved". */
  sections: jsonb("sections").$type<string[]>().notNull().default([]),
  approved: jsonb("approved").$type<string[]>().notNull().default([]),
  /** awaiting (coachee has not answered) | active | declined | stopped (coachee withdrew) */
  status: text("status").notNull().default("awaiting"),
  /** Coach-written themes, encrypted. Shown to the coachee before they decide. */
  themesEnc: text("themes_enc"),
  respondedAt: timestamp("responded_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** Messages between a coach and one coachee. Body encrypted. Deleted with the coachee. */
export const coachMessages = pgTable("coach_messages", {
  id: id(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  sender: text("sender").notNull(), // coach | coachee
  bodyEnc: text("body_enc").notNull(),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("coach_messages_coachee_idx").on(t.coacheeId, t.createdAt)]);

/** A team or practice. Created by an administrator, who sets the number of seats. The organisation sees counts only, never coachee data. */
export const organisations = pgTable("organisations", {
  id: id(),
  name: text("name").notNull(),
  ownerEmail: text("owner_email").notNull(),
  seatLimit: integer("seat_limit").notNull().default(3),
  creditsPool: integer("credits_pool").notNull().default(0), // shared AI credits the owner bought for the whole team
  createdAt: createdAt(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
});

/** A seat. The owner holds one too. Membership is by email, so it follows the coach's account once they sign up. */
export const organisationMembers = pgTable("organisation_members", {
  id: id(),
  orgId: text("org_id").notNull().references(() => organisations.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  createdAt: createdAt(),
  removedAt: timestamp("removed_at", { withTimezone: true }),
}, (t) => [uniqueIndex("organisation_members_unique").on(t.orgId, t.email)]);

/** A coaching model written by a coach (spec s20). Stages are prompts tied to a layer; no coachee content is held here. */
export const customCoachingModels = pgTable("custom_coaching_models", {
  id: id(),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  orgId: text("org_id"), // set when the owner shares the model with the whole team
  name: text("name").notNull(),
  summary: text("summary").notNull().default(""),
  stages: jsonb("stages").$type<{ id: string; label: string; layer: string; purpose: string; prompts: string[] }[]>().notNull(),
  createdAt: createdAt(),
}, (t) => [index("custom_coaching_models_coach_idx").on(t.coachId)]);

/**
 * Bring-your-own temporary audio storage (any S3-compatible bucket). Audio still lives there only until it is transcribed,
 * then it is deleted, exactly as with the platform bucket. A coach has one of their own; a team owner can set one for the team.
 * Keys are encrypted. Never holds anything except short-lived audio in the customer's bucket.
 */
export const storageConnections = pgTable("storage_connections", {
  id: id(),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  orgId: text("org_id"), // set for a team connection (created by the team owner)
  endpoint: text("endpoint").notNull(),
  region: text("region").notNull().default("auto"),
  bucket: text("bucket").notNull(),
  accessKeyEnc: text("access_key_enc").notNull(),
  secretEnc: text("secret_enc").notNull(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  createdAt: createdAt(),
  removedAt: timestamp("removed_at", { withTimezone: true }),
}, (t) => [index("storage_connections_coach_idx").on(t.coachId)]);

/* ---------- AI watch and resource center ---------- */

/** The AI's periodic review of one coachee: what changed, what to do. Built from labels and counts only, never free text. */
export const coachInsights = pgTable("coach_insights", {
  id: id(),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  signalHash: text("signal_hash").notNull(), // what the review was based on; a new review runs only when this changes
  content: jsonb("content").$type<{ headline: string; steps: string[]; focus: string; themes: string[] }>().notNull(),
  createdAt: createdAt(),
  dismissedAt: timestamp("dismissed_at", { withTimezone: true }),
}, (t) => [index("coach_insights_coachee_idx").on(t.coacheeId, t.createdAt)]);

/** A link the coach saved, or one the AI found. Audience decides who may see it in their coaching space. */
export const resources = pgTable("resources", {
  id: id(),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  url: text("url").notNull(),
  kind: text("kind").notNull().default("article"), // video | article | podcast | tool | other
  source: text("source"), // site name, e.g. TED
  note: text("note"), // why it is worth their time
  topic: text("topic"), // the growth area it serves
  origin: text("origin").notNull().default("coach"), // coach | ai
  audience: text("audience").notNull().default("draft"), // draft | all | selected | suggested
  createdAt: createdAt(),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
}, (t) => [index("resources_coach_idx").on(t.coachId)]);

/** Which coachee a resource is shared with, or was suggested for (and why, in labels only). */
export const resourceAudience = pgTable("resource_audience", {
  id: id(),
  resourceId: text("resource_id").notNull().references(() => resources.id, { onDelete: "cascade" }),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  state: text("state").notNull().default("suggested"), // suggested | shared | dismissed
  reason: text("reason"),
  sharedAt: timestamp("shared_at", { withTimezone: true }),
  viewedAt: timestamp("viewed_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("resource_audience_unique").on(t.resourceId, t.coacheeId)]);

/**
 * A voice rehearsal: the coachee practises a conversation with a fictional AI persona the coach set up.
 * No audio and no transcript is stored. The only text kept is the short summary the coachee chose to share.
 * status: offered -> consented -> started -> ended, or declined / cancelled.
 */
export const rehearsals = pgTable("rehearsals", {
  id: id(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  /** A made-up first name. Never a real person. */
  personaName: text("persona_name").notNull(),
  /** What the persona is like and what the situation is. Written by the coach, fictional and without real names. */
  scenario: text("scenario").notNull(),
  mood: text("mood").notNull().default("neutral"),
  voice: text("voice").notNull().default("marin"),
  maxMinutes: integer("max_minutes").notNull().default(10),
  status: text("status").notNull().default("offered"),
  consentAt: timestamp("consent_at", { withTimezone: true }),
  startedAt: timestamp("started_at", { withTimezone: true }),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  seconds: integer("seconds"),
  /** OpenAI token counts for this practice (audio/text in and out), added up in the browser. Only for working out real cost. */
  usage: jsonb("usage").$type<Record<string, number>>(),
  /** The coachee's short summary, encrypted. Only set when they chose to share it with the coach. */
  summaryEnc: text("summary_enc"),
  summarySharedAt: timestamp("summary_shared_at", { withTimezone: true }),
  /** Started by the coachee from their standing access, not offered one by one. */
  standing: boolean("standing").notNull().default(false),
  /** The words spoken, as a list of turns, encrypted. Readable by the coachee and their coach. Deleted at retainUntil or earlier on request. */
  transcriptEnc: text("transcript_enc"),
  retainUntil: timestamp("retain_until", { withTimezone: true }),
  transcriptDeletedAt: timestamp("transcript_deleted_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
}, (t) => [index("rehearsals_coachee_idx").on(t.coacheeId)]);

/** One short spoken sample per AI voice ("Hi, my name is ..."), made once and kept so coaches can hear a voice before choosing it. */
export const voiceSamples = pgTable("voice_samples", {
  voice: text("voice").primaryKey(),
  audioB64: text("audio_b64").notNull(),
  mime: text("mime").notNull().default("audio/mpeg"),
  createdAt: createdAt(),
});

/** Enquiries from the public site: a coach asking for access, someone looking for a coach, or a general question. The details are encrypted; only the type, the mode and the status are readable without the key. */
export const contactRequests = pgTable("contact_requests", {
  id: id(),
  kind: text("kind").notNull(), // coach_access | find_coach | other
  mode: text("mode"), // online | in_person | either (find_coach only)
  status: text("status").notNull().default("new"), // new | handled
  payloadEnc: text("payload_enc").notNull(),
  emailHash: text("email_hash").notNull(), // for rate limiting only
  createdAt: createdAt(),
}, (t) => [index("contact_requests_created_idx").on(t.createdAt)]);

/**
 * Anonymous ratings of a coach's sessions, given by coachees. A row holds NO coachee id, session id or exact time
 * (only the month), so it cannot be traced to a person. Rows stay hidden from the coach until three or more are
 * waiting; then they are released together as one batch.
 */
export const sessionFeedback = pgTable(
  "session_feedback",
  {
    id: id(),
    coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    month: text("month").notNull(),
    ratings: jsonb("ratings").notNull(),
    helped: jsonb("helped").notNull(),
    tryMore: jsonb("try_more").notNull(),
    commentEnc: text("comment_enc"),
    batchId: text("batch_id"),
    releasedAt: timestamp("released_at", { withTimezone: true }),
  },
  (t) => [index("session_feedback_coach_idx").on(t.coachId)],
);

/** Keeps one rating per session per coachee. Deliberately has no key shared with session_feedback. */
export const sessionFeedbackReceipts = pgTable(
  "session_feedback_receipts",
  {
    id: id(),
    coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
    sessionId: text("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("session_feedback_receipt_uq").on(t.coacheeId, t.sessionId)],
);

/** The AI-written developmental summary of the free-text comments in one released batch. */
export const sessionFeedbackWriteups = pgTable("session_feedback_writeups", {
  batchId: text("batch_id").primaryKey(),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  textEnc: text("text_enc").notNull(),
  createdAt: createdAt(),
});

/** The coach's own invoicing set-up: currency, who the invoice is from, bank details, fixed and ask-each-time fields. Encrypted. */
export const billingProfiles = pgTable("billing_profiles", {
  coachId: text("coach_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  currency: text("currency").notNull().default("AED"),
  prefix: text("prefix").notNull().default("INV"),
  nextNumber: integer("next_number").notNull().default(1),
  dataEnc: text("data_enc").notNull(),
});

/** An issued invoice: an immutable encrypted snapshot of what was sent. */
export const invoices = pgTable(
  "invoices",
  {
    id: id(),
    coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    coacheeId: text("coachee_id").references(() => coachees.id, { onDelete: "set null" }),
    number: text("number").notNull(),
    currency: text("currency").notNull(),
    totalCents: integer("total_cents").notNull(),
    snapshotEnc: text("snapshot_enc").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("invoices_coach_idx").on(t.coachId)],
);

/** Assessment reports the coachee uploads (text read in their browser). Private until the coachee releases them to the coach. */
export const coacheeReports = pgTable(
  "coachee_reports",
  {
    id: id(),
    coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    textEnc: text("text_enc").notNull(),
    sharedAt: timestamp("shared_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("coachee_reports_coachee_idx").on(t.coacheeId)],
);

/** A letter from the coach to the coachee (welcome or closing). Hidden until the coach releases it. */
export const coacheeLetters = pgTable(
  "coachee_letters",
  {
    id: id(),
    coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // welcome | closing
    textEnc: text("text_enc").notNull(),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("coachee_letters_uq").on(t.coacheeId, t.kind)],
);

/** The coach's recommended book, shown to all their coachees in the Library. The newest row is the current one. */
export const coachBooks = pgTable("coach_books", {
  id: id(),
  coachId: text("coach_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  author: text("author").notNull(),
  isbn: text("isbn"),
  why: text("why"),
  createdAt: createdAt(),
});

/** Browser push for the coach (a coachee wrote to them). Generic notice only. */
export const coachPushSubscriptions = pgTable("coach_push_subscriptions", {
  id: id(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: createdAt(),
});

/** Kept after a coachee's data is deleted so their old link can say so. Holds a link hash and a date, nothing personal. */
export const deletionReceipts = pgTable("deletion_receipts", {
  id: id(),
  tokenHash: text("token_hash").notNull().unique(),
  approvedAt: timestamp("approved_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Evidence that something is (or is not) changing, kept in four separate lanes so they are never blended:
 * behaviour (observed), stakeholder (what others say), outcome (business result). Self-reported confidence lives in goal_ratings.
 */
export const goalEvidence = pgTable("goal_evidence", {
  id: id(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // behaviour | stakeholder | outcome
  result: text("result").notNull(), // better | same | worse | mixed
  noteEnc: text("note_enc").notNull(),
  source: text("source"), // where it came from: a session, a check-in, an interview, a report
  observedOn: timestamp("observed_on", { withTimezone: true }).notNull().defaultNow(),
  shareable: boolean("shareable").notNull().default(false), // the coach has approved sharing this with a sponsor
  createdAt: createdAt(),
}, (t) => [index("goal_evidence_coachee_idx").on(t.coacheeId, t.observedOn)]);

/** The coach says a suggested question or signal is not relevant for this coachee. It stays gone. */
export const signalDismissals = pgTable("signal_dismissals", {
  id: id(),
  coachId: text("coach_id").notNull(),
  coacheeId: text("coachee_id").notNull().references(() => coachees.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("signal_dismissals_unique").on(t.coacheeId, t.key)]);
