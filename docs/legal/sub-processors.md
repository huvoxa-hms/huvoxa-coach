# Sub-processors (DRAFT: confirm each against current contracts)

| Purpose | Provider | Data | Location | Notes to verify |
|---|---|---|---|---|
| Hosting | Vercel | App traffic | [region] | DPA |
| Database | Neon | Encrypted/de-identified records | [region] | Point-in-time recovery window vs deletion promise |
| Audio storage (brief) | Cloudflare R2 | Audio until transcribed | [region] | Deleted after transcription, 24h backstop |
| Transcription | Deepgram (proposed) | Audio | US | Model-improvement opt-out is requested on every call; get written confirmation |
| AI analysis | Anthropic | De-identified text only | US | Commercial terms: no training on API data; check retention |
| Payments | PayPal | Payment details (never stored by us) | [ ] | |
| Email | [provider] | Email addresses | [ ] | |
