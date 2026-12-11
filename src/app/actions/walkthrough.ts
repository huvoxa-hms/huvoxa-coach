"use server";
import { revalidatePath } from "next/cache";
import { requireCoach } from "@/lib/auth/session";
import { getCipher } from "@/lib/security/crypto";
import { explainScale, saveDetailedScores, type ExplainedT } from "@/lib/walkthrough/service";
import { db } from "./common";

export type ExplainResult = { ok: true; data: ExplainedT } | { ok: false; error: string };

/** Costs one credit on the managed option. The gateway refuses when the balance is too low. */
export async function explainAction(coacheeId: string, input: { assessmentId: string; scale: string; target?: number; modelId?: string | null }): Promise<ExplainResult> {
  const { actor } = await requireCoach();
  try { return { ok: true, data: await explainScale({ db: db(), cipher: getCipher() }, actor, coacheeId, input) }; }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" }; }
}

export async function saveDetailedAction(coacheeId: string, assessmentId: string, scores: Record<string, number>): Promise<{ ok: boolean; error?: string }> {
  const { actor } = await requireCoach();
  try { await saveDetailedScores(db(), actor, coacheeId, assessmentId, scores); } catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" }; }
  revalidatePath(`/coachees/${coacheeId}/walkthrough`);
  return { ok: true };
}
