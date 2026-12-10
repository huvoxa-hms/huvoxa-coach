/** Only models that have been tested for output quality are offered (spec s8). Add a model here only after testing. */
export const SUPPORTED_MODELS = ["claude-sonnet-5-5", "claude-opus-5-5", "claude-haiku-5-5"] as const;
export type SupportedModel = (typeof SUPPORTED_MODELS)[number];
export const DEFAULT_MODEL: SupportedModel = "claude-sonnet-5-5";

export const isSupportedModel = (m: string): m is SupportedModel => (SUPPORTED_MODELS as readonly string[]).includes(m);

/** Credits charged per request on the managed option. Set after real session costs are known (spec s10). */
export const CREDIT_COST: Record<string, number> = {
  briefing: 1,
  debrief: 5,
  coachee_feedback: 2,
  insight: 2,
  resource_search: 4,
  plan: 3,
};
export const creditsFor = (purpose: string) => CREDIT_COST[purpose] ?? 1;
