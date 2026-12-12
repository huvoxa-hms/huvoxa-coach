"use server";
import { headers } from "next/headers";
import { blockDemo } from "@/lib/demo/guard";
import { redirect } from "next/navigation";
import { requireCoach, requireSupervisor, requireUser } from "@/lib/auth/session";
import { createConsentInvite, submitPortalConsent, usePortalConsent, withdrawPortalConsent } from "@/lib/phase2/consent-portal";
import { acceptSupervisorInvite, inviteSupervisor, revokeShare, revokeSupervisor, shareWithSupervisor, shareExtracts } from "@/lib/phase2/supervision";
import { db, fail, str } from "./common";
import { sendEmail } from "@/lib/email";
import { contactsConfigured, getContacts, looksLikeEmail } from "@/lib/contacts/store";
import { threesixtyRaters } from "@/lib/db/schema";
import { sha256Hex } from "@/lib/security/crypto";
import { eq } from "drizzle-orm";
import { createSponsorLink, revokeSponsorLinks, respondToSponsorRequest, stopSponsorSharing } from "@/lib/sponsor/service";

/** Email is a convenience: the link is always shown on screen too, so a failed send never blocks the work. The address is used once and not stored. */
async function trySend(m: { to: string; subject: string; text: string }) {
  try { if (!process.env.RESEND_API_KEY) return false; await sendEmail(m); return true; } catch { return false; }
}

const baseUrl = () => process.env.APP_URL ?? "http://localhost:3000";

export async function createConsentLinkAction(coacheeId: string, f: FormData) {
  await blockDemo();
  const { actor } = await requireCoach();
  let token: string;
  try { token = (await createConsentInvite(db(), actor, coacheeId)).token; } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  const to = str(f, "email");
  const sent = to ? await trySend({ to, subject: "Your coaching consent", text: `Your coach has asked you to review and agree how your coaching sessions are handled. Nothing starts until you agree, and you can change your mind at any time.\n\n${(process.env.APP_URL ?? "").replace(/\/$/, "")}/consent/${token}\n\nThe link works for 14 days.` }) : false;
  redirect(`/coachees/${coacheeId}?tab=connect&link=${token}${sent ? "&emailed=1" : ""}`);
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
  await blockDemo();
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

export async function shareExtractsAction(sessionId: string, f: FormData) {
  const { actor } = await requireCoach();
  const to = `/supervision/extracts/${sessionId}`;
  try {
    await shareExtracts(db(), getCipher(), actor, { inviteId: str(f, "supervisor"), sessionId, indexes: f.getAll("seg").map(Number), withDebrief: f.get("summary") === "on", warningConfirmed: f.get("warning") === "on" });
  } catch (e) { return fail(to, e); }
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


/* ---------- Administrator ---------- */
import { requireAdmin } from "@/lib/auth/session";
import { grantCredits, inviteCoach, revokeCoachInvite, setFrameworkRequestStatus, setSuspended } from "@/lib/admin/admin";

export async function inviteCoachAction(f: FormData) {
  await blockDemo();
  const a = await requireAdmin();
  const to = str(f, "email");
  try { await inviteCoach(db(), a, to, Number(str(f, "credits") || 0)); } catch (e) { return fail("/admin", e); }
  const sent = await trySend({ to, subject: "You are invited to Huvoxa Coach", text: `You have been invited to Huvoxa Coach, a coaching workspace with private session preparation and debriefs.\n\nCreate your account with this email address:\n${(process.env.APP_URL ?? "").replace(/\/$/, "")}/signup\n\nIf you were not expecting this, ignore this email.` });
  redirect(`/admin?saved=1${sent ? "&emailed=1" : ""}`);
}
export async function revokeCoachInviteAction(email: string) {
  const a = await requireAdmin();
  try { await revokeCoachInvite(db(), a, email); } catch (e) { return fail("/admin", e); }
  redirect("/admin");
}
export async function grantCreditsAction(coachId: string, f: FormData) {
  await blockDemo();
  const a = await requireAdmin();
  try { await grantCredits(db(), a, coachId, Number(str(f, "amount")), str(f, "reason")); } catch (e) { return fail("/admin", e); }
  redirect("/admin?saved=1");
}
export async function suspendAction(coachId: string, suspend: boolean) {
  await blockDemo();
  const a = await requireAdmin();
  try { await setSuspended(db(), a, coachId, suspend); } catch (e) { return fail("/admin", e); }
  redirect("/admin");
}

/* ---------- Coachee app ---------- */
import { addNote, createCoacheeAccess, deleteNote, revokeCoacheeAccess, saveCoacheeFeedback, shareNote } from "@/lib/phase2/coachee-app";
import { getCipher } from "@/lib/security/crypto";

export async function createCoacheeLinkAction(coacheeId: string, f: FormData) {
  await blockDemo();
  const { actor } = await requireCoach();
  let token: string;
  try { token = (await createCoacheeAccess(db(), actor, coacheeId)).token; } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  const to = str(f, "email");
  const sent = to ? await trySend({ to, subject: "Your coaching space", text: `Your coach has set up a private space for your coaching: your goal, experiments, questionnaires and notes. Your notes stay private unless you send them.\n\n${(process.env.APP_URL ?? "").replace(/\/$/, "")}/me/${token}\n\nOn your phone, open the link and add it to your home screen. The link works for 90 days. Please do not forward it.` }) : false;
  redirect(`/coachees/${coacheeId}?tab=connect&app=${token}${sent ? "&emailed=1" : ""}`);
}
export async function revokeCoacheeLinkAction(coacheeId: string) {
  const { actor } = await requireCoach();
  try { await revokeCoacheeAccess(db(), actor, coacheeId); } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  redirect(`/coachees/${coacheeId}?tab=connect`);
}
export async function addNoteAction(token: string, f: FormData) {
  try { await addNote(db(), getCipher(), token, { text: str(f, "text"), kind: str(f, "kind") === "topic" ? "topic" : "note", share: f.get("share") === "on", reflection: str(f, "kind") === "reflection" }); } catch (e) { return fail(`/me/${token}`, e); }
  redirect(`/me/${token}?tab=${str(f, "kind") === "note" ? "notes" : "practice"}`);
}
export async function shareNoteAction(token: string, noteId: string) {
  try { await shareNote(db(), token, noteId); } catch (e) { return fail(`/me/${token}`, e); }
  redirect(`/me/${token}?tab=notes`);
}
export async function deleteNoteAction(token: string, noteId: string) {
  try { await deleteNote(db(), token, noteId); } catch (e) { return fail(`/me/${token}`, e); }
  redirect(`/me/${token}?tab=notes`);
}
export async function saveFeedbackAction(sessionId: string, f: FormData) {
  const { actor } = await requireCoach();
  try { await saveCoacheeFeedback(db(), getCipher(), actor, sessionId, str(f, "text"), f.get("approve") === "on"); } catch (e) { return fail(`/sessions/${sessionId}`, e); }
  redirect(`/sessions/${sessionId}`);
}

/* ---------- Billing ---------- */
import { startCheckout } from "@/lib/billing/billing";
import { HttpPayPal } from "@/lib/billing/paypal";

export async function buyCreditsAction(packId: string) { await blockDemo(); return buyFor(packId, null); }
export async function buyTeamCreditsAction(orgId: string, packId: string) { await blockDemo(); return buyFor(packId, orgId); }

async function buyFor(packId: string, orgId: string | null) {
  const { actor } = await requireCoach();
  let url: string;
  try { url = (await startCheckout(db(), HttpPayPal.fromEnv(), actor, packId, baseUrl(), orgId)).approveUrl; } catch (e) { return fail(orgId ? `/team?org=${orgId}` : "/billing", e); }
  redirect(url);
}

export async function frameworkStatusAction(id: string, status: string) {
  const a = await requireAdmin();
  try { await setFrameworkRequestStatus(db(), a, id, status); } catch (e) { return fail("/admin", e); }
  redirect("/admin?saved=1");
}

/* ---------- Pairing by QR, check-ins ---------- */
import { createPairing, mintAppAccessFromInvite } from "@/lib/phase2/consent-portal";
import { addCoacheeEvidence, checkIn, checkInWithNote } from "@/lib/phase2/coachee-app";

export async function startPairingAction(coacheeId: string) {
  const { actor } = await requireCoach();
  let r: { token: string; inviteId: string };
  try { r = await createPairing(db(), actor, coacheeId); } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  redirect(`/coachees/${coacheeId}/pair?i=${r.inviteId}&t=${r.token}`);
}
export async function openMyAppAction(token: string) {
  let app: string;
  try { app = await mintAppAccessFromInvite(db(), token); } catch (e) { return fail(`/consent/${token}`, e); }
  redirect(`/me/${app}?welcome=1`);
}
export async function checkInFormAction(token: string, commitmentId: string, f: FormData) {
  try { await checkInWithNote(db(), getCipher(), token, commitmentId, { outcome: str(f, "outcome"), happened: str(f, "happened"), hard: str(f, "hard"), decidedBy: str(f, "decidedBy"), measure: str(f, "measure") }); } catch (e) { return fail(`/me/${token}`, e); }
  redirect(`/me/${token}?tab=home`);
}
export async function coacheeEvidenceAction(token: string, f: FormData) {
  try { await addCoacheeEvidence(db(), getCipher(), token, { kind: str(f, "kind"), result: str(f, "result"), note: str(f, "note") }); } catch (e) { return fail(`/me/${token}`, e); }
  redirect(`/me/${token}?tab=${str(f, "back") === "journey" ? "journey" : "home"}`);
}
export async function checkInAction(token: string, commitmentId: string, outcome: string) {
  try { await checkIn(db(), token, commitmentId, outcome); } catch (e) { return fail(`/me/${token}`, e); }
  redirect(`/me/${token}?tab=home`);
}

/* ---------- Between-session advice ---------- */
import { deleteAdvice, draftRecap, draftReflectionReply, draftTips, saveAdvice } from "@/lib/phase2/between";

export async function draftTipsAction(sessionId: string) {
  const { actor } = await requireCoach();
  try { await draftTips({ db: db(), cipher: getCipher() }, actor, sessionId); } catch (e) { return fail(`/sessions/${sessionId}`, e); }
  redirect(`/sessions/${sessionId}`);
}
export async function draftRecapAction(sessionId: string) {
  const { actor } = await requireCoach();
  try { await draftRecap({ db: db(), cipher: getCipher() }, actor, sessionId); } catch (e) { return fail(`/sessions/${sessionId}`, e); }
  redirect(`/sessions/${sessionId}`);
}
export async function draftReplyAction(coacheeId: string, noteId: string) {
  const { actor } = await requireCoach();
  try { await draftReflectionReply({ db: db(), cipher: getCipher() }, actor, noteId); } catch (e) { return fail(`/coachees/${coacheeId}?tab=connect`, e); }
  redirect(`/coachees/${coacheeId}?tab=connect`);
}
export async function saveAdviceAction(backTo: string, tipId: string, f: FormData) {
  const { actor } = await requireCoach();
  try { await saveAdvice(db(), getCipher(), actor, tipId, { text: str(f, "text"), approve: f.get("approve") === "on" }); } catch (e) { return fail(backTo, e); }
  redirect(backTo);
}
export async function deleteAdviceAction(backTo: string, tipId: string) {
  const { actor } = await requireCoach();
  try { await deleteAdvice(db(), actor, tipId); } catch (e) { return fail(backTo, e); }
  redirect(backTo);
}

/* ---------- Questionnaires ---------- */
import { assignQuestionnaire, cancelQuestionnaire, submitQuestionnaire } from "@/lib/questionnaires/service";
import { getQuestionnaire } from "@/lib/questionnaires/defs";
import { AnswersInvalid, type Answers } from "@/lib/questionnaires/score";

export async function assignQuestionnaireAction(coacheeId: string, formData: FormData) {
  const { actor } = await requireCoach();
  try { await assignQuestionnaire(db(), actor, coacheeId, String(formData.get("questionnaire") ?? "")); } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  redirect(`/coachees/${coacheeId}?tab=insights#questionnaires`);
}
export async function cancelQuestionnaireAction(coacheeId: string, responseId: string) {
  const { actor } = await requireCoach();
  try { await cancelQuestionnaire(db(), actor, coacheeId, responseId); } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  redirect(`/coachees/${coacheeId}?tab=insights#questionnaires`);
}
/** Form fields: l_<itemId> (1-5), imp_<domain>, sat_<domain> (1-10), t_<questionId> (text). */
export async function submitQuestionnaireAction(token: string, responseId: string, formData: FormData) {
  const raw: Answers = { likert: {}, wheel: {}, text: {} };
  const wheel: Record<string, { importance?: number; satisfaction?: number }> = {};
  for (const [k, v] of formData.entries()) {
    const val = String(v);
    if (k.startsWith("l_")) raw.likert[k.slice(2)] = Number(val);
    else if (k.startsWith("imp_")) (wheel[k.slice(4)] ??= {}).importance = Number(val);
    else if (k.startsWith("sat_")) (wheel[k.slice(4)] ??= {}).satisfaction = Number(val);
    else if (k.startsWith("t_")) raw.text[k.slice(2)] = val;
  }
  for (const [d, w] of Object.entries(wheel)) raw.wheel[d] = { importance: w.importance ?? NaN, satisfaction: w.satisfaction ?? NaN };
  try { await submitQuestionnaire(db(), getCipher(), token, responseId, raw); }
  catch (e) {
    if (e instanceof AnswersInvalid) return fail(`/me/${token}/q/${responseId}`, new Error(e.issues[0]));
    return fail(`/me/${token}/q/${responseId}`, e);
  }
  redirect(`/me/${token}?done=1`);
}
void getQuestionnaire;

/* ---------- HDS 360 ---------- */
import { addRater, closeRound, createRound, removeRater, submitRater } from "@/lib/hds360/service";
import { ALL_ITEMS } from "@/lib/hds360/items";

export async function createRoundAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  let id = "";
  try { id = await createRound(db(), actor, coacheeId, str(f, "title")); } catch (e) { return fail(`/coachees/${coacheeId}/360`, e); }
  redirect(`/coachees/${coacheeId}/360#${id}`);
}
export async function addRaterAction(coacheeId: string, roundId: string, f: FormData) {
  const { actor } = await requireCoach();
  let token = "";
  try { token = await addRater(db(), getCipher(), actor, coacheeId, roundId, str(f, "group"), str(f, "label")); } catch (e) { return fail(`/coachees/${coacheeId}/360`, e); }
  const to = str(f, "email");
  if (to && contactsConfigured() && looksLikeEmail(to)) {
    // Keep the address (encrypted, in the separate contacts database) only so up to a few reminders can go out until they answer.
    const [r] = await db().select({ id: threesixtyRaters.id }).from(threesixtyRaters).where(eq(threesixtyRaters.tokenHash, sha256Hex(token))).limit(1);
    if (r) await getContacts().put("rater", r.id, to);
  }
  if (to) await trySend({ to, subject: "Your confidential feedback is requested", text: `You have been asked to give honest, confidential feedback on a leader as part of their development. It takes about 10 minutes, and we may send a couple of reminders until you have answered. Your answers are combined with others in your group and never shown on their own.\n\n${(process.env.APP_URL ?? "").replace(/\/$/, "")}/r/${token}\n\nThis link is for you only. Please do not forward it.` });
  redirect(`/coachees/${coacheeId}/360#${roundId}`);
}
export async function removeRaterAction(coacheeId: string, roundId: string, raterId: string) {
  const { actor } = await requireCoach();
  try { await removeRater(db(), actor, coacheeId, roundId, raterId); } catch (e) { return fail(`/coachees/${coacheeId}/360`, e); }
  redirect(`/coachees/${coacheeId}/360#${roundId}`);
}
export async function closeRoundAction(coacheeId: string, roundId: string) {
  const { actor } = await requireCoach();
  try { await closeRound(db(), actor, coacheeId, roundId); } catch (e) { return fail(`/coachees/${coacheeId}/360`, e); }
  redirect(`/coachees/${coacheeId}/360/${roundId}`);
}
export async function submitRaterAction(token: string, f: FormData) {
  const answers: Record<string, number> = {};
  for (const i of ALL_ITEMS) answers[i.key] = Number(f.get(`i_${i.key}`));
  try { await submitRater(db(), token, answers); } catch (e) { return fail(`/r/${token}`, e); }
  redirect(`/r/${token}?done=1`);
}

/* ---------- Progress, activities ---------- */
import { assignActivity, completeActivity, rateGoalByCoach, rateGoalByLink, removeActivity } from "@/lib/progress/service";

export async function rateGoalAction(token: string, f: FormData) {
  try { await rateGoalByLink(db(), token, Number(f.get("rating"))); } catch (e) { return fail(`/me/${token}`, e); }
  redirect(`/me/${token}?tab=home#goal`);
}
export async function coachRateGoalAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  try { await rateGoalByCoach(db(), actor, coacheeId, Number(f.get("rating"))); } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  redirect(`/coachees/${coacheeId}?tab=progress`);
}
export async function assignActivityAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  const days = Number(f.get("days"));
  try { await assignActivity(db(), actor, coacheeId, str(f, "activity"), days > 0 ? days : null); } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  redirect(`/coachees/${coacheeId}?tab=progress`);
}
export async function removeActivityAction(coacheeId: string, id: string) {
  const { actor } = await requireCoach();
  try { await removeActivity(db(), actor, coacheeId, id); } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  redirect(`/coachees/${coacheeId}?tab=progress`);
}
export async function completeActivityAction(token: string, id: string, f: FormData) {
  try { await completeActivity(db(), getCipher(), token, id, str(f, "reflection")); } catch (e) { return fail(`/me/${token}`, e); }
  redirect(`/me/${token}?tab=learn#activities`);
}

export async function createSponsorLinkAction(coacheeId: string, f: FormData) {
  await blockDemo();
  const { actor } = await requireCoach();
  let token: string;
  try { token = (await createSponsorLink(db(), getCipher(), actor, coacheeId, { sections: f.getAll("section").map(String), themes: str(f, "themes") })).token; } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  redirect(`/coachees/${coacheeId}?tab=connect&part=sponsor&sponsor=${token}`);
}
export async function respondSponsorRequestAction(token: string, linkId: string, f: FormData) {
  const decline = f.get("decision") === "decline";
  try { await respondToSponsorRequest(db(), token, linkId, decline ? [] : f.getAll("section").map(String)); } catch (e) { return fail(`/me/${token}`, e); }
  redirect(`/me/${token}?tab=home&done=sponsor`);
}
export async function stopSponsorSharingAction(token: string) {
  try { await stopSponsorSharing(db(), token); } catch (e) { return fail(`/me/${token}`, e); }
  redirect(`/me/${token}?tab=home&done=sponsor`);
}
export async function revokeSponsorLinksAction(coacheeId: string) {
  const { actor } = await requireCoach();
  try { await revokeSponsorLinks(db(), actor, coacheeId); } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  redirect(`/coachees/${coacheeId}?tab=connect&part=sponsor`);
}

export async function savePhotoAction(token: string, dataUrl: string): Promise<{ error?: string }> {
  try { const { setPhoto } = await import("@/lib/photo/service"); await setPhoto(db(), getCipher(), token, dataUrl); return {}; } catch (e) { return { error: e instanceof Error ? e.message : "Could not save" }; }
}
export async function removePhotoAction(token: string): Promise<void> {
  const { removePhoto } = await import("@/lib/photo/service");
  try { await removePhoto(db(), token); } catch { /* link no longer valid */ }
}

import { submitFeedback, DIMENSIONS } from "@/lib/feedback/service";
export async function rateSessionAction(token: string, f: FormData) {
  const ratings: Record<string, number> = {};
  for (const d of DIMENSIONS) ratings[d.key] = Number(f.get(d.key));
  try { await submitFeedback(db(), getCipher(), token, {comment: str(f, "comment"), ratings, helped: f.getAll("helped").map(String), tryMore: f.getAll("tryMore").map(String) }); } catch (e) { return fail(`/me/${token}?tab=rate`, e); }
  redirect(`/me/${token}?done=rated`);
}

import { writeUpComments } from "@/lib/feedback/service";
export async function writeUpFeedbackAction() {
  const { actor } = await requireCoach();
  try { await writeUpComments({ db: db(), cipher: getCipher() }, actor); } catch (e) { return fail("/feedback", e); }
  redirect("/feedback");
}

import { addReport, setReportShared, deleteReport, saveMyProfile } from "@/lib/phase2/reports";
import { saveInvoiceToByToken } from "@/lib/billings/service";
export async function addReportAction(token: string, f: FormData) {
  try { await addReport(db(), getCipher(), token, str(f, "title"), String(f.get("text") ?? ""), f.get("share") === "on"); } catch (e) { return fail(`/me/${token}?tab=reports`, e); }
  redirect(`/me/${token}?tab=reports&done=report`);
}
export async function reportSharedAction(token: string, id: string, shared: boolean) {
  await setReportShared(db(), token, id, shared);
  redirect(`/me/${token}?tab=reports`);
}
export async function deleteReportAction(token: string, id: string) {
  await deleteReport(db(), token, id);
  redirect(`/me/${token}?tab=reports`);
}
export async function saveMyProfileAction(token: string, f: FormData) {
  try { await saveMyProfile(db(), token, str(f, "preferredName")); } catch (e) { return fail(`/me/${token}?tab=settings`, e); }
  redirect(`/me/${token}?tab=settings&done=saved`);
}
export async function saveMyInvoiceToAction(token: string, f: FormData) {
  try { await saveInvoiceToByToken(db(), getCipher(), token, { name: str(f, "name"), details: str(f, "details"), email: str(f, "email"), tax: str(f, "tax") }); } catch (e) { return fail(`/me/${token}?tab=settings`, e); }
  redirect(`/me/${token}?tab=settings&done=saved`);
}

import { saveLetter, setBook } from "@/lib/phase2/letters";
export async function saveLetterAction(coacheeId: string, kind: "welcome" | "closing", f: FormData) {
  const { actor } = await requireCoach();
  try { await saveLetter(db(), getCipher(), actor, coacheeId, kind, String(f.get("text") ?? ""), f.get("do") === "release"); } catch (e) { return fail(`/coachees/${coacheeId}?tab=overview`, e); }
  redirect(`/coachees/${coacheeId}?tab=overview`);
}
export async function setBookAction(f: FormData) {
  const { actor } = await requireCoach();
  try { await setBook(db(), actor, { title: str(f, "title"), author: str(f, "author"), isbn: str(f, "isbn"), why: str(f, "why") }); } catch (e) { return fail("/resources", e); }
  redirect("/resources?done=book");
}

/* ---------- Data request (coachee asks for everything to be deleted) ---------- */
import { approveAndDelete, cancelRequest, markInProgress, requestDeletion } from "@/lib/phase2/data-request";
import { getStorage } from "@/lib/pipeline/byo-storage";
import { pushToCoach, WebPushSender } from "@/lib/phase2/push";
import { coachEmail } from "@/lib/messages/service";

export async function requestDataDeletionAction(token: string) {
  let r: { coachId: string; coacheeId: string; already: boolean };
  try { r = await requestDeletion(db(), token); } catch (e) { return fail(`/me/${token}`, e); }
  if (!r.already) {
    const url = `/coachees/${r.coacheeId}`;
    try { if (process.env.VAPID_PRIVATE_KEY) await pushToCoach(db(), new WebPushSender(), r.coachId, { title: "Huvoxa Coach", body: "A coachee sent you a request.", url, tag: "request" }); } catch { /* best effort */ }
    try { const to = await coachEmail(db(), r.coachId); if (to && process.env.RESEND_API_KEY) await trySend({ to, subject: "A coachee sent you a request", text: `One of your coachees asked for their data to be deleted. Sign in to review it:\n${baseUrl()}${url}` }); } catch { /* best effort */ }
  }
  redirect(`/me/${token}?tab=settings&done=data#data`);
}
export async function cancelDataRequestAction(token: string) {
  try { await cancelRequest(db(), token); } catch (e) { return fail(`/me/${token}`, e); }
  redirect(`/me/${token}?tab=settings#data`);
}
export async function markDataRequestAction(coacheeId: string) {
  const { actor } = await requireCoach();
  try { await markInProgress(db(), actor, coacheeId); } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  redirect(`/coachees/${coacheeId}`);
}
export async function approveDataRequestAction(coacheeId: string, f: FormData) {
  await blockDemo();
  const { actor } = await requireCoach();
  try {
    if (str(f, "confirm") !== "DELETE") throw new Error("Type DELETE to confirm");
    await approveAndDelete(db(), getStorage(db(), getCipher()), actor, coacheeId);
  } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  redirect("/dashboard");
}

import { setResultShared } from "@/lib/phase2/shared-results";
export async function shareResultAction(coacheeId: string, resultId: string, shared: boolean) {
  const { actor } = await requireCoach();
  try { await setResultShared(db(), actor, coacheeId, resultId, shared); } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  redirect(`/coachees/${coacheeId}?tab=insights#share-results`);
}
