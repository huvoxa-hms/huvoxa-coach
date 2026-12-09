import { describe, expect, it } from "vitest";
import { providerStatus } from "@/lib/ai/provider-terms";

const base = { aiMode: "byok" as const, aiProvider: "anthropic", aiKeyEnc: "x", aiTermsConfirmedAt: null, aiTermsProvider: null };
describe("provider terms", () => {
  it("managed mode meets the standard by design", () => expect(providerStatus({ ...base, aiMode: "managed" }).ok).toBe(true));
  it("byok without confirmation warns", () => expect(providerStatus(base).warnings.join()).toContain("confirmed"));
  it("byok with confirmation is fine", () => expect(providerStatus({ ...base, aiTermsConfirmedAt: new Date(), aiTermsProvider: "anthropic" }).ok).toBe(true));
  it("warns when the provider changed after confirming", () => expect(providerStatus({ ...base, aiTermsConfirmedAt: new Date(), aiTermsProvider: "other" }).ok).toBe(false));
  it("warns when there is no key", () => expect(providerStatus({ ...base, aiKeyEnc: null as never }).warnings.join()).toContain("No API key"));
});
