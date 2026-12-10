import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { questionnaireResponses, threesixtyRaters, threesixtyRounds } from "@/lib/db/schema";
import type { ContactStore } from "@/lib/contacts/store";
import { unsubscribeToken } from "@/lib/contacts/store";
import type { Cipher } from "@/lib/security/crypto";
import { computeNudges } from "@/lib/phase2/coachee-app";
import { unreadForCoachee } from "@/lib/messages/service";

/**
 * Email reminders. The text never says anything about the coaching itself: a coachee only learns that something is waiting.
 * Coachees: at most one every 3 days, only when there is something to do (an experiment check-in, a questionnaire, an unread message). The open-ended "capture a note" prompt never triggers an email. Raters: a reminder every 3 days
 * after the first 3 days, for up to 14 days from the invitation, until they have answered.
 */
export type Mailer = (m: { to: string; subject: string; text: string }) => Promise<void>;
const DAY = 86_400_000;
const base = () => (process.env.APP_URL ?? "").replace(/\/$/, "");
const footer = (id: string) => `\n\nTo stop these emails: ${base()}/unsubscribe/${unsubscribeToken(id)}`;

export async function sendEmailReminders(db: Db, cipher: Cipher, contacts: ContactStore, mail: Mailer, now = new Date()) {
  let coachees = 0, raters = 0, skipped = 0, failed = 0;

  for (const c of await contacts.list("coachee")) {
    if (c.lastSentAt && now.getTime() - c.lastSentAt.getTime() < 3 * DAY) { skipped++; continue; }
    const waiting = (await computeNudges(db, c.subjectId)).some((n) => n.kind !== "note")
      || (await unreadForCoachee(db, c.subjectId)) > 0
      || (await db.select({ id: questionnaireResponses.id }).from(questionnaireResponses).where(and(eq(questionnaireResponses.coacheeId, c.subjectId), eq(questionnaireResponses.status, "assigned"))).limit(1)).length > 0;
    if (!waiting) { skipped++; continue; }
    try {
      await mail({ to: c.email, subject: "You have something waiting", text: `You have something waiting in your coaching space. Open the link your coach sent you (you can also find it on your phone's home screen).${footer(c.id)}` });
      await contacts.markSent(c.id, now); coachees++;
    } catch { failed++; }
  }

  const open = await db.select({ id: threesixtyRaters.id, tokenEnc: threesixtyRaters.tokenEnc, createdAt: threesixtyRaters.createdAt })
    .from(threesixtyRaters).innerJoin(threesixtyRounds, eq(threesixtyRounds.id, threesixtyRaters.roundId))
    .where(and(eq(threesixtyRounds.status, "open"), isNull(threesixtyRaters.submittedAt)));
  const byId = new Map(open.map((r) => [r.id, r]));
  for (const c of await contacts.list("rater")) {
    const r = byId.get(c.subjectId);
    const age = r ? now.getTime() - r.createdAt.getTime() : 0;
    if (!r || age < 3 * DAY || age > 14 * DAY || (c.lastSentAt && now.getTime() - c.lastSentAt.getTime() < 3 * DAY)) { skipped++; continue; }
    try {
      await mail({ to: c.email, subject: "Reminder: your confidential feedback", text: `A short reminder: you were asked to give confidential feedback on a leader. It takes about 10 minutes and your answers are never shown on their own.\n\n${base()}/r/${cipher.decrypt(r.tokenEnc)}${footer(c.id)}` });
      await contacts.markSent(c.id, now); raters++;
    } catch { failed++; }
  }
  return { coachees, raters, skipped, failed };
}
