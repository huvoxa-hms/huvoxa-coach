"use server";
import { redirect } from "next/navigation";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getCipher } from "@/lib/security/crypto";
import { addEvidence, removeEvidence, saveBaseline, setShareable } from "@/lib/evidence/service";

const back = (id: string, msg?: string) => redirect(`/coachees/${id}?tab=progress${msg ? `&error=${encodeURIComponent(msg)}` : ""}`);
const msgOf = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

export async function addEvidenceAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  const on = String(f.get("on") ?? "");
  try {
    await addEvidence(getDb(), getCipher(), actor, coacheeId, { kind: String(f.get("kind") ?? ""), result: String(f.get("result") ?? ""), note: String(f.get("note") ?? ""), source: String(f.get("source") ?? ""), observedOn: /^\d{4}-\d{2}-\d{2}$/.test(on) ? new Date(on + "T12:00:00Z") : undefined });
  } catch (e) { return back(coacheeId, msgOf(e)); }
  back(coacheeId);
}
export async function shareEvidenceAction(coacheeId: string, evidenceId: string, on: boolean) {
  const { actor } = await requireCoach();
  await setShareable(getDb(), actor, coacheeId, evidenceId, on);
  back(coacheeId);
}
export async function removeEvidenceAction(coacheeId: string, evidenceId: string) {
  const { actor } = await requireCoach();
  await removeEvidence(getDb(), actor, coacheeId, evidenceId);
  back(coacheeId);
}
export async function saveBaselineAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  const r = String(f.get("review") ?? "");
  try { await saveBaseline(getDb(), getCipher(), actor, coacheeId, String(f.get("baseline") ?? ""), /^\d{4}-\d{2}-\d{2}$/.test(r) ? new Date(r + "T09:00:00Z") : null); } catch (e) { return back(coacheeId, msgOf(e)); }
  back(coacheeId);
}
