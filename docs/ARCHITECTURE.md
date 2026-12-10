# Architecture

Next.js 16 (App Router, server actions), Drizzle on Neon Postgres, Better Auth, R2 for temporary audio, Anthropic for analysis.

## Privacy rules enforced in code
1. Identity vault: real names live only in `vault_entities`, AES-256-GCM encrypted. Coachee rows hold a neutral label.
2. De-identification: deterministic replacement; unknown capitalised names and long numbers are flagged for the coach; `finalise()` leak-scans. Only `finalise()`/`restoreApproved()` can produce `DeidentifiedText`.
3. AI gateway accepts only `DeidentifiedText` matching an approved `deid_runs` hash, or leak-scanned structured labels. DB CHECK requires a deid_run for text requests.
4. Audio: stored only for transcription, deleted immediately after, 24h sweep backstop. No recording without a consent record (DB CHECK).
5. Audit log is append-only (trigger). Coachee deletion cascades.
6. Admins and supervisors cannot open coachee data.

## Spec traceability
Sessions and states: lib/pipeline/session.ts. Consent s17: pipeline/consent.ts. Briefing: pipeline/briefing.ts (rules, no AI). Debrief with verified quotes and risk flags: pipeline/debrief.ts. Layers s25: model/layers.ts. Assessments (percentile plug-ins, licence confirmation): lib/assessments. Retention: lib/retention.

## Practice conversations (voice rehearsal)

- A coach offers a practice (made-up persona, mood, voice, 3 to 15 minutes, a fictional situation). The coachee reads a consent screen and agrees on their own phone. Nothing starts before that.
- The phone connects straight to OpenAI Realtime over WebRTC. Our server only mints a short-lived key (`src/lib/rehearsal/service.ts`, `mintOpenAiKey`) and sets the persona rules. No audio and no transcript is stored. Each practice can be started once. A coach can start at most 20 per 30 days.
- The only text kept is a short summary the coachee has read and chosen to share. It is encrypted.
- Env vars: `OPENAI_API_KEY` (sensitive), optional `OPENAI_REALTIME_MODEL` (default `gpt-realtime-2.1-mini`). The page CSP allows `https://api.openai.com` for the connection step.
- The face is `src/components/DotFace.tsx`: about 10,000 soft dots in WebGL, features only hinted, driven by the loudness and four-band spectrum of the voice (`face-audio.ts`). It is the single face used in the product. Mood is read every frame and never rebuilds the drawing context. `MatrixFace.tsx` is kept only as an emergency fallback for devices with no WebGL.
- Not built yet: voice enrolment (needs its own consent), an AI debrief of the call (the coachee-approved summary is used instead), per-minute billing, a server-side hard cut-off (the 15-minute cap is enforced on the phone).

## Practice v2: standing access, transcripts, record (supersedes "no transcript is kept" above)
- Coach switches **standing practice access** on per coachee (weekly limit default 3, minutes default 10, up to 5 scenarios). Coachee agrees once (consent v2, `practice_consent_version`), then picks a scenario any time. Weekly allowance is counted from `started_at`, so failed starts cost nothing. Switching off or withdrawing blocks new practices.
- **Transcript**: the phone collects both sides as text (OpenAI input transcription + the partner's audio transcript); stored AES-256-GCM in `rehearsals.transcript_enc`. No audio is kept. Readable by the coachee (own history, can delete) and the owning coach (can delete). `retain_until` = 12 months; the cron sweep runs `purgeExpiredTranscripts`. Withdrawing can delete all.
- The partner may give short practical feedback (instructions updated), says it is an AI, and keeps the crisis step-out rules.
- **Record tab** (`src/lib/record/timeline.ts`): one timeline of sessions, assessments, questionnaires, 360 rounds, shared notes and practices. Cast avatar interviews are no longer planned: the matrix face (DotFace) is the product's avatar.
- **Not built yet**: automatic de-identified AI analysis of transcripts (gateway `deid_runs` are session-bound; needs replace-all-known-names plus auto-redaction of name-like words, block on leak; residual risk: unusual identifying details such as a unique role). Server-side hard time cut-off.

### Practice v2.1
- Platform caps: at most 5 practices a week, 15 minutes each (lengths 5/10/15). Cost: `practiceCredits(minutes)` = 1 credit per 2 minutes, minimum 2 (10 min = 5 credits). Charged to the team pool first, then the coach's balance, when the coachee starts the call; a failed start charges nothing. Credits are used whatever AI mode the coach is in (OpenAI is the platform's key). Ledger row written per practice.
- Voice samples: `GET /api/voice-sample/[voice]` (coaches only) makes "Hi, my name is X, and I look forward to chatting with you." once with OpenAI text-to-speech (`OPENAI_TTS_MODEL`, default gpt-4o-mini-tts) and keeps it in `voice_samples`. The coach's voice picker has a Hear it button.
- Connect tab is now four parts: 1 Consent & app, 2 Practice, 3 Messages, 4 Sponsor report (`?tab=connect&part=`).

### Public site and enquiries
- Public pages (always dark, indexable): `/` (journey tabs, live questionnaire charts, practice demo, phone app), `/for-coaches`, `/library`, `/for-coachees`, `/contact`. Signed-in coaches are sent from `/` to /dashboard. Everything else stays noindex (`robots.ts`). Components in `src/components/mk/`. Counts and library content (questionnaires, assessments, activities, models, session flow) are read from code, so the site cannot drift from the product.
- Site rules (Debri's decisions): never name competitors; no "not yet" or limitation lists; no legal-style disclaimers or repeated privacy claims; sell outcomes and the whole solution; keep it visual and multi-page.
- `/contact` has three kinds: find a coach (country, city, online/in person/either, language, topic), coach access, other. Stored in `contact_requests`, payload AES-256-GCM encrypted, honeypot field, 3 per email per hour. Administrators get an email with no personal details and read the enquiries on /admin (#enquiries). No automatic matching: a person replies.
