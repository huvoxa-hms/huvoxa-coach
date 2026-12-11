"use server";
import { redirect } from "next/navigation";
import { blockDemo } from "@/lib/demo/guard";
import { requireCoach } from "@/lib/auth/session";
import { getCipher } from "@/lib/security/crypto";
import { requireOwnCoachee } from "@/lib/security/access";
import { audit } from "@/lib/security/audit";
import { contactsConfigured, getContacts, looksLikeEmail, unsubscribeToken } from "@/lib/contacts/store";
import { coachEmail, sendFromCoach, sendFromCoachee } from "@/lib/messages/service";
import { pushToCoach, pushToCoachee, WebPushSender } from "@/lib/phase2/push";
import { sendEmail } from "@/lib/email";
import { db, fail, str } from "./common";

const base = () => (process.env.APP_URL ?? "").replace(/\/$/, "");

/** Stores the coachee's email in the separate contacts database. The coach confirms the coachee agreed. */
export async function saveContactAction(coacheeId: string, f: FormData) {
  await blockDemo();
  const { actor } = await requireCoach();
  try {
    await requireOwnCoachee(db(), actor, coacheeId);
    if (!contactsConfigured()) throw new Error("The separate contacts database is not set up yet");
    const email = str(f, "email").toLowerCase();
    if (!looksLikeEmail(email)) throw new Error("That does not look like an email address");
    if (f.get("agreed") !== "on") throw new Error("Confirm that the coachee agreed to get reminder emails");
    await getContacts().put("coachee", coacheeId, email);
    await audit(db(), { actorId: actor.userId, action: "contact.stored", entity: "coachee", entityId: coacheeId, coacheeId });
  } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  redirect(`/coachees/${coacheeId}?tab=connect&part=messages&saved=1`);
}

export async function removeContactAction(coacheeId: string) {
  const { actor } = await requireCoach();
  try {
    await requireOwnCoachee(db(), actor, coacheeId);
    await getContacts().removeSubjects("coachee", [coacheeId]);
    await audit(db(), { actorId: actor.userId, action: "contact.removed", entity: "coachee", entityId: coacheeId, coacheeId });
  } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  redirect(`/coachees/${coacheeId}?tab=connect&part=messages`);
}

/** A new message reaches the coachee by push and, if they have given an address, by a generic email (at most one an hour). */
export async function notifyCoacheeOfMessage(coacheeId: string) {
  try { if (process.env.VAPID_PRIVATE_KEY) await pushToCoachee(db(), new WebPushSender(), coacheeId, { title: "Your coaching", body: "You have a new message.", url: "?tab=messages", tag: "msg" }); } catch { /* push is best effort */ }
  try {
    const [c] = await getContacts().get("coachee", [coacheeId]);
    if (c && !c.unsubscribed && (!c.lastSentAt || Date.now() - c.lastSentAt.getTime() > 3_600_000)) {
      await sendEmail({ to: c.email, subject: "You have a new message", text: `You have a new message in your coaching space. Open the link your coach sent you.\n\nTo stop these emails: ${base()}/unsubscribe/${unsubscribeToken(c.id)}` });
      await getContacts().markSent(c.id, new Date());
    }
  } catch { /* email is best effort */ }
}

export async function sendCoachMessageAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  try { await sendFromCoach(db(), getCipher(), actor, coacheeId, str(f, "text")); } catch (e) { return fail(`/coachees/${coacheeId}`, e); }
  await notifyCoacheeOfMessage(coacheeId);
  redirect(`/coachees/${coacheeId}?tab=connect&part=messages#messages`);
}

/** Same as above, from the inbox: stay in the inbox on the same conversation. */
export async function sendInboxMessageAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  try { await sendFromCoach(db(), getCipher(), actor, coacheeId, str(f, "text")); } catch (e) { return fail(`/messages?c=${coacheeId}`, e); }
  await notifyCoacheeOfMessage(coacheeId);
  redirect(`/messages?c=${coacheeId}`);
}

export async function sendCoacheeMessageAction(token: string, f: FormData) {
  let r: { firstUnread: boolean; coachId: string; coacheeId: string };
  try { r = await sendFromCoachee(db(), getCipher(), token, str(f, "text")); } catch (e) { return fail(`/me/${token}`, e); }
  // Like a chat app: every message reaches the coach's phone at once. Email stays a once-per-unread-run backup.
  try { if (process.env.VAPID_PRIVATE_KEY) await pushToCoach(db(), new WebPushSender(), r.coachId, { title: "Huvoxa Coach", body: "A coachee sent you a message.", url: `/messages?c=${r.coacheeId}`, tag: "msg" }); } catch { /* push is best effort */ }
  if (r.firstUnread) {
    try {
      const to = await coachEmail(db(), r.coachId);
      if (to && process.env.RESEND_API_KEY) await sendEmail({ to, subject: "A coachee sent you a message", text: `One of your coachees sent you a message. Sign in to read it:\n${base()}/dashboard` });
    } catch { /* best effort */ }
  }
  redirect(`/me/${token}?tab=messages`);
}
