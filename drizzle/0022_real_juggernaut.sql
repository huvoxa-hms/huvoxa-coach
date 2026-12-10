CREATE TABLE "voice_samples" (
	"voice" text PRIMARY KEY NOT NULL,
	"audio_b64" text NOT NULL,
	"mime" text DEFAULT 'audio/mpeg' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
