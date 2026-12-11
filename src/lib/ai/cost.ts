/**
 * What the AI providers charge us, in US dollars. Used to turn logged usage into real cost and to set credit prices.
 * Update these when a provider changes its price list. Credit price = cost x CREDIT_MARGIN_MULTIPLE.
 */
export const CLAUDE_PRICE_PER_MILLION: Record<string, { in: number; out: number }> = {
  "claude-sonnet-5-5": { in: 2, out: 10 },
  "claude-haiku-5-5": { in: 0.1, out: 0.5 },
  "claude-opus-5-5": { in: 4, out: 20 },
};
/** Web search tool, per search, when a request uses it (resource finding). Check against the current Anthropic price list. */
export const WEB_SEARCH_PER_SEARCH = 0.01;
/** OpenAI gpt-realtime-2.1-mini, per million tokens. */
export const REALTIME_PRICE_PER_MILLION = { audioIn: 10, audioOut: 20, textIn: 0.6, textOut: 2.4, cachedIn: 0.3 };
/** Deepgram nova-3, pre-recorded, per minute. */
export const TRANSCRIBE_PER_MINUTE = 0.0043;
/** Credits are priced at this multiple of measured cost (60% margin). */
export const CREDIT_MARGIN_MULTIPLE = 2.5;

export function claudeCost(model: string, tokensIn: number, tokensOut: number): number {
  const p = CLAUDE_PRICE_PER_MILLION[model] ?? { in: 2, out: 10 };
  return (tokensIn * p.in + tokensOut * p.out) / 1_000_000;
}

/** Cost of one practice from the usage the browser reported (see RehearsalRoom). Cached input is billed at the cached rate. */
export function realtimeCost(u: Record<string, number>, seconds: number): number {
  const p = REALTIME_PRICE_PER_MILLION;
  const cached = u.inCached ?? 0;
  const audioIn = Math.max(0, (u.inAudio ?? 0) - cached);
  const m = 1_000_000;
  return (audioIn * p.audioIn + cached * p.cachedIn + (u.inText ?? 0) * p.textIn + (u.outAudio ?? 0) * p.audioOut + (u.outText ?? 0) * p.textOut) / m
    + (seconds / 60) * 0.003; // input transcription (gpt-4o-mini-transcribe)
}
