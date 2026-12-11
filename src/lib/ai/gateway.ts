import { and, eq, gte, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { aiRequests, coachProfiles, deidRuns, organisations } from "@/lib/db/schema";
import { findLeaks, type DeidentifiedText, type VaultEntity } from "@/lib/privacy/deidentify";
import { sha256Hex, type Cipher } from "@/lib/security/crypto";
import { poolOrgFor, chargePool } from "@/lib/team/pool";
import { creditsFor, DEFAULT_MODEL, isSupportedModel } from "./models";
import { SYSTEM_GUARDRAILS } from "./prompts";
import { AnthropicProvider, type AiProvider } from "./provider";

/**
 * The AI gateway: the single place the app talks to an AI provider (spec s8, s9).
 *
 *  - Session text is accepted only as DeidentifiedText, and only if it matches an approved de-identification run.
 *  - Structured data is accepted only after a leak scan against the coachee's vault.
 *  - The app's guardrail prompt is always prepended. Coaches cannot change it.
 *  - Only supported models are used. A coach's own key is decrypted only here, in memory.
 *  - Every request is logged, and charged on the managed option.
 */

export class GatewayBlocked extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GatewayBlocked";
  }
}

declare const structuredBrand: unique symbol;
/** Structured, label-only data (scores, layer names, labels). Created only by `makeStructured`. */
export type StructuredLabels = { readonly [structuredBrand]: "StructuredLabels"; readonly json: string };

export function makeStructured(payload: unknown, entities: VaultEntity[]): StructuredLabels {
  const json = JSON.stringify(payload);
  if (findLeaks(json, entities).length > 0) throw new GatewayBlocked("Structured data contains an identifier");
  return { json } as StructuredLabels;
}

export type AiInput =
  | { class: "deidentified_text"; text: DeidentifiedText; deidRunId: string; extra?: StructuredLabels }
  | { class: "structured_labels"; payload: StructuredLabels };

export type GatewayContext = {
  db: Db;
  cipher: Cipher;
  coachId: string;
  sessionId?: string;
  purpose: "briefing" | "debrief" | "coachee_feedback" | "insight" | "resource_search" | "plan" | "explain";
  /** Allow web search for this call (resource finding only). */
  search?: boolean;
  instruction: string;
  /** For tests only. In production the provider is built from the coach's settings. */
  providerOverride?: AiProvider;
  maxTokens?: number;
  /** Throws if the answer is not usable. The call is then free: any credits charged are given back. */
  check?: (text: string) => void;
};

export async function runAi(ctx: GatewayContext, input: AiInput): Promise<{ text: string; requestId: string; sources: { url: string; title: string }[] }> {
  const { db } = ctx;
  const [profile] = await db.select().from(coachProfiles).where(eq(coachProfiles.userId, ctx.coachId)).limit(1);
  if (!profile) throw new GatewayBlocked("No coach profile");
  if (!profile.registrationAcceptedAt) throw new GatewayBlocked("Registration and confidentiality agreement not accepted");
  if (profile.suspendedAt) throw new GatewayBlocked("This account is suspended");

  const model = profile.aiModel ?? DEFAULT_MODEL;
  if (!isSupportedModel(model)) throw new GatewayBlocked(`Model "${model}" is not on the supported list`);

  // 1. What may be sent
  let userContent: string;
  let deidRunId: string | null = null;
  if (input.class === "deidentified_text") {
    const [run] = await db.select().from(deidRuns).where(eq(deidRuns.id, input.deidRunId)).limit(1);
    if (!run || run.status !== "approved") throw new GatewayBlocked("Text has not been approved by the coach");
    if (ctx.sessionId && run.sessionId !== ctx.sessionId) throw new GatewayBlocked("Approval belongs to a different session");
    if (run.outputHash !== sha256Hex(input.text)) throw new GatewayBlocked("Text changed after it was approved");
    deidRunId = run.id;
    userContent = `${ctx.instruction}\n\n<transcript>\n${input.text}\n</transcript>${input.extra ? `\n\n<data>\n${input.extra.json}\n</data>` : ""}`;
  } else {
    userContent = `${ctx.instruction}\n\n<data>\n${input.payload.json}\n</data>`;
  }

  // 2. Whose key, and can they pay
  const cost = profile.aiMode === "managed" ? creditsFor(ctx.purpose) : 0;
  const poolOrg = cost > 0 ? await poolOrgFor(db, ctx.coachId, cost) : null;
  if (cost > 0 && !poolOrg && profile.creditsBalance < cost) throw new GatewayBlocked("Not enough credits");

  let provider = ctx.providerOverride;
  if (!provider) {
    if (profile.aiMode === "byok") {
      if (!profile.aiKeyEnc) throw new GatewayBlocked("No API key saved");
      provider = new AnthropicProvider(ctx.cipher.decrypt(profile.aiKeyEnc));
    } else {
      const key = process.env.ANTHROPIC_API_KEY;
      if (!key) throw new GatewayBlocked("Managed AI is not configured");
      provider = new AnthropicProvider(key);
    }
  }

  // 3. Call
  const inputHash = sha256Hex(userContent);
  let res;
  try {
    res = await provider.complete({ model, system: SYSTEM_GUARDRAILS, user: userContent, maxTokens: ctx.maxTokens ?? 4096, search: ctx.search });
  } catch (err) {
    await db.insert(aiRequests).values({
      coachId: ctx.coachId, sessionId: ctx.sessionId ?? null, purpose: ctx.purpose, inputClass: input.class, deidRunId,
      mode: profile.aiMode, provider: provider.name, model, inputHash, status: "failed",
    });
    throw err;
  }

  // 4. Log and charge
  let chargedOrgId: string | null = null;
  if (cost > 0 && poolOrg && (await chargePool(db, poolOrg, cost))) chargedOrgId = poolOrg;
  else if (cost > 0) {
    const charged = await db
      .update(coachProfiles)
      .set({ creditsBalance: sql`${coachProfiles.creditsBalance} - ${cost}` })
      .where(and(eq(coachProfiles.userId, ctx.coachId), gte(coachProfiles.creditsBalance, cost)))
      .returning({ b: coachProfiles.creditsBalance });
    if (charged.length === 0) throw new GatewayBlocked("Not enough credits");
  }
  const [row] = await db
    .insert(aiRequests)
    .values({
      coachId: ctx.coachId, sessionId: ctx.sessionId ?? null, purpose: ctx.purpose, inputClass: input.class, deidRunId,
      mode: profile.aiMode, provider: provider.name, model, inputHash,
      tokensIn: res.tokensIn, tokensOut: res.tokensOut, creditsCharged: cost, chargedOrgId,
    })
    .returning({ id: aiRequests.id });
  if (ctx.check) {
    try { ctx.check(res.text); } catch (err) {
      await refundAi(db, row!.id);
      throw err;
    }
  }
  return { text: res.text, requestId: row!.id, sources: res.sources ?? [] };
}

/** Gives back the credits of an AI call whose answer turned out unusable. Safe to call twice. */
export async function refundAi(db: Db, requestId: string): Promise<void> {
  const [r] = await db.select().from(aiRequests).where(eq(aiRequests.id, requestId)).limit(1);
  if (!r || r.creditsCharged <= 0 || r.status === "refunded") return;
  if (r.chargedOrgId) await db.update(organisations).set({ creditsPool: sql`${organisations.creditsPool} + ${r.creditsCharged}` }).where(eq(organisations.id, r.chargedOrgId));
  else await db.update(coachProfiles).set({ creditsBalance: sql`${coachProfiles.creditsBalance} + ${r.creditsCharged}` }).where(eq(coachProfiles.userId, r.coachId));
  await db.update(aiRequests).set({ status: "refunded" }).where(eq(aiRequests.id, requestId));
}
