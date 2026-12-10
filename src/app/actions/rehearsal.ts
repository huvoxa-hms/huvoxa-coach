"use server";
import { redirect } from "next/navigation";
import { requireCoach } from "@/lib/auth/session";
import { getCipher } from "@/lib/security/crypto";
import { cancelRehearsal, consentRehearsal, declineRehearsal, endRehearsal, offerRehearsal } from "@/lib/rehearsal/service";
import { db, fail, str } from "./common";

/** Coach: set up a practice conversation for a coachee. Nothing starts until the coachee agrees on their own screen. */
export async function offerRehearsalAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  try {
    await offerRehearsal(db(), actor, coacheeId, { personaName: str(f, "persona"), scenario: str(f, "scenario"), mood: str(f, "mood"), voice: str(f, "voice"), maxMinutes: Number(f.get("minutes") ?? 10) });
  } catch (e) { return fail(`/coachees/${coacheeId}?tab=connect`, e); }
  redirect(`/coachees/${coacheeId}?tab=connect&rehearsal=offered`);
}
export async function cancelRehearsalAction(coacheeId: string, rehearsalId: string) {
  const { actor } = await requireCoach();
  try { await cancelRehearsal(db(), actor, coacheeId, rehearsalId); } catch (e) { return fail(`/coachees/${coacheeId}?tab=connect`, e); }
  redirect(`/coachees/${coacheeId}?tab=connect`);
}

/** Coachee: agree to the practice, on their own screen. */
export async function consentRehearsalAction(token: string, rehearsalId: string) {
  try { await consentRehearsal(db(), token, rehearsalId); } catch (e) { return fail(`/me/${token}/rehearse/${rehearsalId}`, e); }
  redirect(`/me/${token}/rehearse/${rehearsalId}`);
}
export async function declineRehearsalAction(token: string, rehearsalId: string) {
  try { await declineRehearsal(db(), token, rehearsalId); } catch (e) { return fail(`/me/${token}`, e); }
  redirect(`/me/${token}`);
}
/** Called by the practice screen when it ends. Returns an error message instead of redirecting, so the screen can show it. */
export async function finishRehearsalAction(token: string, rehearsalId: string, seconds: number, summary: string, share: boolean): Promise<{ error?: string }> {
  try { await endRehearsal(db(), getCipher(), token, rehearsalId, { seconds, summary, share }); return {}; } catch (e) { return { error: e instanceof Error ? e.message : "Could not save" }; }
}
