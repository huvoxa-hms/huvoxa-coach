"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireCoach, requireSupervisor, requireUser } from "@/lib/auth/session";
import { createConsentInvite, submitPortalConsent, usePortalConsent, withdrawPortalConsent } from "@/lib/phase2/consent-portal";
import { acceptSupervisorInvite, inviteSupervisor, revokeShare, revokeSupervisor, shareWithSupervisor } from "@/lib/phase2/supervision";
import { db, fail, str } from "./common";

const baseUrl = () => process.env.APP_URL ?? "http://localhost:3000";

export async function createConsentLinkAction(coacheeId: string) {
  const { actor } = await requireCoach();
  let token: string;
  try { token = (await createConsentInvite(db(), actor, coacheeId)).token; } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  redirect(`/coachees/${coacheeId}?link=${token}`);
}

export async function usePortalConsentAction(sessionId: string) {
  const { actor } = await requireCoach();
  try { await usePortalConsent(db(), actor, sessionId); } catch (e) { return fail(`/sessions/${sessionId}`, e); }
  redirect(`/sessions/${sessionId}`);
}

/** Public: the coachee is not signed in. The token is the only credential, so every call re-checks it. */
export async function submitConsentAction(token: string, f: FormData) {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  try { await submitPortalConsent(db(), token, { agree: f.get("agree") === "on", allowSupervisorShare: f.get("supervisor") !== "no" }, ip); } catch (e) { return fail(`/consent/${token}`, e); }
  redirect(`/consent/${token}?done=1`);
}

export async function withdrawConsentPortalAction(token: string, f: FormData) {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  try { await withdrawPortalConsent(db(), token, { requestDeletion: f.get("delete") === "on" }, ip); } catch (e) { return fail(`/consent/${token}`, e); }
  redirect(`/consent/${token}?withdrawn=1`);
}

export async function inviteSupervisorAction(f: FormData) {
  const { actor } = await requireCoach();
  let link: string;
  try { link = (await inviteSupervisor(db(), actor, str(f, "email"), baseUrl())).link; } catch (e) { return fail("/supervision", e); }
  redirect(`/supervision?invited=${encodeURIComponent(link)}`);
}

export async function revokeSupervisorAction(inviteId: string) {
  const { actor } = await requireCoach();
  try { await revokeSupervisor(db(), actor, inviteId); } catch (e) { return fail("/supervision", e); }
  redirect("/supervision");
}

export async function shareAction(f: FormData) {
  const { actor } = await requireCoach();
  try {
    await shareWithSupervisor(db(), actor, { inviteId: str(f, "supervisor"), sessionId: str(f, "session"), items: f.getAll("items").map(String), warningConfirmed: f.get("warning") === "on" });
  } catch (e) { return fail("/supervision", e); }
  redirect("/supervision?shared=1");
}

export async function revokeShareAction(shareId: string) {
  const { actor } = await requireCoach();
  try { await revokeShare(db(), actor, shareId); } catch (e) { return fail("/supervision", e); }
  redirect("/supervision");
}

export async function acceptSupervisorAction(token: string, f: FormData) {
  const u = await requireUser();
  try { await acceptSupervisorInvite(db(), u.id, token, f.get("agree") === "on"); } catch (e) { return fail(`/supervisor/accept?token=${token}`, e); }
  redirect("/supervisor");
}

