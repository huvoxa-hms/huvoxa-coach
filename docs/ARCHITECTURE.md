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
