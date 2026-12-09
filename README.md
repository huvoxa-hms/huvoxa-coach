# Huvoxa Coach

Coaching app for the four-layer model (Relationship, Insight, Change, Transfer). Hosted at coach.huvoxa.io. This is the foundation release, built to the Product Specification.

## What works now
- Coach sign-in (invitation only), onboarding, settings (AI option, licence confirmation, assessment import)
- Coachees under neutral labels, goals, Hogan results uploaded by the coach (CSV)
- Session flow: briefing (rules-built) -> consent -> device-microphone recording -> transcription -> de-identification -> coach review -> AI debrief -> next briefing
- Debrief extras: questioning metrics counted from the transcript (talk share, open/closed/leading questions), boundary flags with a suggested step (contract, refer, supervision)
- Background queue: recordings are processed by a worker with retries, so no request has to stay open
- AI provider terms: bring-your-own-key coaches confirm data and training settings, with the date recorded
- Coachee consent portal: a private link where the coachee gives, reviews or withdraws consent, declines supervision sharing, or asks for deletion
- Supervisor role: invite, confidentiality agreement, item-by-item sharing (de-identified), withdraw at any time, supervision pack
- Administration (/admin, emails in ADMIN_EMAILS): invite coaches, starting credits, credit adjustments with a ledger, suspend, usage counts (never content)
- Coachee page (/me/link): goal, experiments, approved feedback, private notes, topics for the next session, send-to-coach choice
- Credits by PayPal (/billing): pack purchase, capture with amount check, webhook backup, ledger. Placeholder prices until you set CREDIT_PACKS
- Transcription adapter for Deepgram (always opted out of model improvement), speaker confirmation once per voice
- Library (/library): your own questions by layer and checkpoint (built-in ones can be hidden per coach), your own assessments (licence confirmed, raw scores only until a framework is approved), and requests for interpretation frameworks
- Coaching models: GROW, OSKAR, CLEAR and FUEL as a lens per coachee. The four layers stay the engine; the briefing shows the model's stage prompts for the current layer
- Admin screen for coaches' framework requests (open, in progress, done)
- In-person pairing (QR): the coach taps Pair, a branded QR opens the coachee's consent page on their own phone, the coach's screen updates live (waiting, scanned, consented), and the coachee can open their coaching app from the same page
- Coachee app (spec s18), an installable web app, no App Store: goal and experiments, check-ins on each experiment (shown in the coach's next briefing), rule-based prompts, voice notes and spoken reflections (audio deleted right after transcription), tips between sessions, replies to reflections, and daily reminders by browser push
- Between-session advice: the AI drafts from de-identified labels only, the coach edits and approves, and the coachee sees it only after approval and on its release day
- Moving-dots pairing QR: a dot cloud condenses into a real QR code, holds long enough to scan, then repeats
- Privacy controls: encrypted identity vault, de-identified-only AI gateway, audio deleted right after transcription (24h backstop), append-only audit log, coachee deletion cascade

## Run locally
1. `cp .env.example .env.local` and fill in values (generate keys with `openssl rand -base64 32`)
2. `npm install`
3. `npm run db:migrate` then `npm run db:seed`
4. `npm run dev`

Checks: `npm run typecheck`, `npm test`, `npm run build`.

## Deploy (Vercel + Neon + Cloudflare R2)
1. Neon: create a project, copy the pooled connection string to `DATABASE_URL`. Run `npm run db:migrate` and `npm run db:seed` against it.
2. R2: create a private bucket. Add a CORS rule allowing PUT from https://coach.huvoxa.io. Create an API token (object read/write) and set the `R2_*` variables.
3. Vercel: import the repo, set every variable in `.env.example`, add the domain coach.huvoxa.io and create the DNS record Vercel shows. Set `APP_URL=https://coach.huvoxa.io`.
4. `SIGNUP_ALLOWLIST` and `ADMIN_EMAILS`: your own email in both. Sign up once, then invite other coaches from /admin.
5. `CRON_SECRET`: any long random string. The cron in vercel.json calls the audio sweep every 30 minutes.
6. `CRON_SECRET` also protects /api/cron/jobs (per-minute worker).
7. PayPal: create a REST app (sandbox first), set `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, add a webhook for PAYMENT.CAPTURE.COMPLETED pointing at /api/paypal/webhook and set `PAYPAL_WEBHOOK_ID`. Set real prices with `CREDIT_PACKS`.
8. Transcription: set `TRANSCRIPTION_PROVIDER=deepgram` and `DEEPGRAM_API_KEY`. Test with a real two-person sample before use.
9. Resend: verify huvoxa.io, set `RESEND_API_KEY`.

## Known gaps and decisions to confirm
- Transcription: Deepgram adapter exists but is untested against the live service. Mock is the default.
- The job worker runs from a per-minute cron (needs a Vercel plan that allows it) and also right after each recording ends.
- Supervisor shares cover results only. De-identified transcript extracts are not shareable yet.
- Coachee page has no voice reflections yet (needs the transcription provider) and no push notifications. It is a private web page, not an installed app.
- PayPal and Deepgram adapters are written from their public documentation and tested with fakes only. Run them in sandbox with a real key before launch.
- Credit prices are placeholders.
- Raw transcript is purged after analysis (my design choice: confirm).
- Voice-profile enrolment (coach vs coachee) is schema and interface only.
- Derailer 360 plug-in is not built.
- HDS/MVPI interpretation text is not bundled, so those frameworks stay "draft" (raw scores only) until you approve interpretation content.
- Proposed layer rules (spec s25) need validating with real sessions.
- Re-identified text shows canonical full names.
- Neon point-in-time restore keeps old data for its retention window. Set that window deliberately because it affects deletion promises.
- Not built yet: sponsor view, team plans, bring-your-own storage, custom coaching models defined by a coach
- The UI has been built and type-checked but not run against live Neon, R2 or a browser. Expect a first-run fix round.

- Legal drafts for lawyer review are in docs/legal (consent, coach and supervisor terms, sub-processors). Nothing there is final.
- Coaching-model prompts are my own wording and are not yet reviewed by you. Debrief coverage is still by layer, not by model stage.

## Key rotation
Set `DATA_ENCRYPTION_KEY_PREVIOUS` to the old key, put the new key in `DATA_ENCRYPTION_KEY`. New writes use the new key; old data still reads.
