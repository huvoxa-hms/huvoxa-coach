"use server";
import { eq } from "drizzle-orm";
import { blockDemo } from "@/lib/demo/guard";
import { redirect } from "next/navigation";
import { coachProfiles } from "@/lib/db/schema";
import { requireCoach } from "@/lib/auth/session";
import { isSupportedModel } from "@/lib/ai/models";
import { getAssessment } from "@/lib/assessments/registry";
import { TERMS_VERSION } from "@/lib/ai/provider-terms";
import { getCipher, last4 } from "@/lib/security/crypto";
import { audit } from "@/lib/security/audit";
import { db, fail, str } from "./common";

export async function saveAiSettings(f: FormData) {
  await blockDemo();
  const { actor } = await requireCoach();
  try {
    const mode = str(f, "mode") === "byok" ? "byok" : "managed";
    const model = str(f, "model");
    if (!isSupportedModel(model)) throw new Error("Choose a model from the supported list");
    const patch: Partial<typeof coachProfiles.$inferInsert> = { aiMode: mode, aiModel: model };
    const key = str(f, "apiKey");
    if (key) {
      if (!key.startsWith("sk-ant-")) throw new Error("That does not look like an Anthropic API key. A chat login cannot be used.");
      patch.aiKeyEnc = getCipher().encrypt(key); // stored encrypted, never shown in full again
      patch.aiKeyLast4 = last4(key);
    }
    if (mode === "byok") {
      const [p] = await db().select().from(coachProfiles).where(eq(coachProfiles.userId, actor.userId)).limit(1);
      if (!key && !p?.aiKeyEnc) throw new Error("Add your API key to use the bring-your-own-key option");
    }
    if (mode === "byok") {
      if (f.get("terms") !== "on") throw new Error("Confirm the provider data and training points to use your own key");
      patch.aiTermsConfirmedAt = new Date();
      patch.aiTermsProvider = "anthropic";
    }
    await db().update(coachProfiles).set(patch).where(eq(coachProfiles.userId, actor.userId));
    await audit(db(), { actorId: actor.userId, action: "settings.ai", entity: "coach_profile", entityId: actor.userId, meta: { mode, model, keyChanged: !!key, termsVersion: mode === "byok" ? TERMS_VERSION : null } });
  } catch (e) {
    return fail("/settings", e);
  }
  redirect("/settings?saved=1");
}

export async function saveBrandAction(f: FormData) {
  const { actor } = await requireCoach();
  try { const { saveBrand } = await import("@/lib/brand/service"); await saveBrand(db(), actor, { name: str(f, "name"), colour: str(f, "colour"), welcome: str(f, "welcome") }); } catch (e) { return fail("/settings", e); }
  redirect("/settings?saved=1");
}

export async function saveLogoAction(dataUrl: string): Promise<{ error?: string }> {
  const { actor } = await requireCoach();
  try { const { setLogo } = await import("@/lib/brand/service"); await setLogo(db(), getCipher(), actor, dataUrl); return {}; } catch (e) { return { error: e instanceof Error ? e.message : "Could not save" }; }
}
export async function removeLogoAction(): Promise<void> {
  const { actor } = await requireCoach();
  const { setLogo } = await import("@/lib/brand/service");
  await setLogo(db(), getCipher(), actor, null);
}
