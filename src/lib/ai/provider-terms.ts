import type { coachProfiles } from "@/lib/db/schema";

/**
 * Spec s9: guide each coach to confirm their AI provider's data and training settings, record the terms that apply,
 * and warn when a chosen provider does not meet the minimum standard. The app cannot read the coach's provider account,
 * so the coach confirms each point and the confirmation is recorded with the date.
 */
export const TERMS_VERSION = "2026-12-v1";

export const PROVIDER_CHECKLIST = [
  "I am using a developer or business API account, not a personal chat login.",
  "I have checked my provider's terms and my account settings, and my data is not used to train the provider's models.",
  "I understand how long my provider keeps requests, and I accept that period for de-identified coaching text.",
  "I have chosen a data region and settings I am comfortable with for my coachees.",
] as const;

export type Profile = typeof coachProfiles.$inferSelect;

export type ProviderStatus = { ok: boolean; warnings: string[] };

/** Managed credits use the app's own connection, which meets the standard by design. BYOK needs the coach's confirmation. */
export function providerStatus(p: Pick<Profile, "aiMode" | "aiProvider" | "aiKeyEnc" | "aiTermsConfirmedAt" | "aiTermsProvider">): ProviderStatus {
  if (p.aiMode === "managed") return { ok: true, warnings: [] };
  const w: string[] = [];
  if (!p.aiKeyEnc) w.push("No API key is saved.");
  if (!p.aiTermsConfirmedAt) w.push("You have not yet confirmed your provider's data and training settings.");
  else if (p.aiTermsProvider && p.aiTermsProvider !== p.aiProvider) w.push("You changed provider after confirming. Confirm the settings for the new provider.");
  return { ok: w.length === 0, warnings: w };
}
