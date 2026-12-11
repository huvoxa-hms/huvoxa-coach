"use server";
import { redirect } from "next/navigation";
import { requireCoach } from "@/lib/auth/session";
import { getCipher } from "@/lib/security/crypto";
import { cancelRehearsal, consentRehearsal, createStandingPractice, consentStanding, declineRehearsal, deleteMyTranscript, deleteTranscriptAsCoach, endRehearsal, offerRehearsal, setStandingAccess, withdrawStanding, MOODS } from "@/lib/rehearsal/service";
import { db, fail, str } from "./common";

/** Coach: set up a practice conversation for a coachee. Nothing starts until the coachee agrees on their own screen. */
export async function offerRehearsalAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  try {
    await offerRehearsal(db(), actor, coacheeId, { personaName: str(f, "persona"), scenario: str(f, "scenario"), mood: str(f, "mood"), voice: str(f, "voice"), maxMinutes: Number(f.get("minutes") ?? 10) });
  } catch (e) { return fail(`/coachees/${coacheeId}?tab=connect&part=practice`, e); }
  redirect(`/coachees/${coacheeId}?tab=connect&part=practice&rehearsal=offered`);
}
export async function cancelRehearsalAction(coacheeId: string, rehearsalId: string) {
  const { actor } = await requireCoach();
  try { await cancelRehearsal(db(), actor, coacheeId, rehearsalId); } catch (e) { return fail(`/coachees/${coacheeId}?tab=connect&part=practice`, e); }
  redirect(`/coachees/${coacheeId}?tab=connect&part=practice`);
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
export async function finishRehearsalAction(token: string, rehearsalId: string, seconds: number, summary: string, share: boolean, transcript: unknown, usage?: unknown): Promise<{ error?: string }> {
  try { await endRehearsal(db(), getCipher(), token, rehearsalId, { seconds, summary, share, transcript, usage }); return {}; } catch (e) { return { error: e instanceof Error ? e.message : "Could not save" }; }
}

/** Coach: standing practice settings. The form has up to 3 scenario rows (names p1..p3). */
export async function setStandingAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  const scenarios = [1, 2, 3, 4, 5].map((i) => ({ personaName: str(f, `p${i}`), scenario: str(f, `s${i}`), mood: str(f, `m${i}`) || MOODS[1][0], voice: str(f, `v${i}`) || "marin" })).filter((x) => x.personaName || x.scenario);
  try { await setStandingAccess(db(), actor, coacheeId, { enabled: f.get("enabled") === "on", weekly: Number(f.get("weekly") ?? 3), minutes: Number(f.get("minutes") ?? 10), scenarios }); } catch (e) { return fail(`/coachees/${coacheeId}?tab=connect&part=practice`, e); }
  redirect(`/coachees/${coacheeId}?tab=connect&part=practice&rehearsal=standing`);
}
export async function deleteTranscriptCoachAction(coacheeId: string, rehearsalId: string) {
  const { actor } = await requireCoach();
  try { await deleteTranscriptAsCoach(db(), actor, coacheeId, rehearsalId); } catch (e) { return fail(`/coachees/${coacheeId}?tab=connect&part=practice`, e); }
  redirect(`/coachees/${coacheeId}?tab=connect&part=practice`);
}

/** Coachee: practice page actions. */
export async function consentStandingAction(token: string) {
  try { await consentStanding(db(), token); } catch (e) { return fail(`/me/${token}/practice`, e); }
  redirect(`/me/${token}/practice`);
}
export async function startStandingAction(token: string, scenarioId: string) {
  let id: string;
  try { id = (await createStandingPractice(db(), token, scenarioId)).id; } catch (e) { return fail(`/me/${token}/practice`, e); }
  redirect(`/me/${token}/rehearse/${id}`);
}
export async function withdrawStandingAction(token: string, deleteAll: boolean) {
  try { await withdrawStanding(db(), token, deleteAll); } catch (e) { return fail(`/me/${token}/practice`, e); }
  redirect(`/me/${token}/practice`);
}
export async function deleteMyTranscriptAction(token: string, rehearsalId: string) {
  try { await deleteMyTranscript(db(), token, rehearsalId); } catch (e) { return fail(`/me/${token}/practice`, e); }
  redirect(`/me/${token}/practice`);
}
