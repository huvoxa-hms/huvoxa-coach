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
