import { createHmac } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { account, sessionFeedback, coachMessages, coachProfiles, coachees, coacheeAccess, rehearsals, user } from "@/lib/db/schema";
import { getAuth } from "@/lib/auth";
import { getCipher, sha256Hex } from "@/lib/security/crypto";
import { getStorage } from "@/lib/pipeline/byo-storage";
import { deleteCoachee } from "@/lib/retention/coachee";
import { loadExampleCoachee, EXAMPLE_STATUS } from "./example";
import { CONSENT_VERSION } from "@/lib/rehearsal/service";
import { DEMO_COACH_EMAIL } from "./access";
import { randomBytes } from "node:crypto";

/**
 * Public demo. One shared coach account and one shared coachee, on invented data only.
 * Nobody types a password: the demo page signs in with a password only the server can work out.
 * The account can read and play, but cannot email, pay, delete or change settings (see guard.ts).
 */
export const DEMO_CREDITS = 40;

/** Known only to the server (derived from the app secret). Never shown, never stored. */
export const demoPassword = () => createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "").update(`demo-login:${DEMO_COACH_EMAIL}`).digest("base64url");

const PRACTICE_TRANSCRIPT = [
  { who: "partner", text: "Hi, I'm Sam. I'm looking forward to chatting. What would you like to talk about today?" },
  { who: "me", text: "I need to tell my team lead that I am taking back the month-end close, and I do not want it to sound like I do not trust her." },
  { who: "partner", text: "That sounds like a tricky one. When you say you are taking it back, what is the real reason?" },
  { who: "me", text: "Honestly, the numbers were wrong last time, and the sponsor expects zero errors." },
  { who: "partner", text: "Okay. If I were your team lead, I would hear that as a verdict on me. Can you say what you want for the next close instead?" },
  { who: "me", text: "I want us to agree two checkpoints, and I will only step in if one of them is missed." },
  { who: "partner", text: "That I could work with. It tells me what you need and it leaves the work with me." },
];
const PRACTICE_SUMMARY = "Key points from this practice\n• Learning: Start with what you need for the next close, not with what went wrong last time.\n• Do next: Agree two checkpoints with the team lead before day one.\n• Learning: Saying when you will step in lets the team keep ownership.";

/** Create the demo coach, the demo coachee and everything in it, if missing. Safe to call on every sign-in. */
export async function ensureDemoCoach(db: Db): Promise<{ userId: string; coacheeId: string }> {
  const auth = getAuth();
  let [u] = await db.select().from(user).where(eq(user.email, DEMO_COACH_EMAIL)).limit(1);
  if (!u) {
    const ctx = await auth.$context;
    const id = crypto.randomUUID();
    [u] = await db.insert(user).values({ id, email: DEMO_COACH_EMAIL, name: "Demo coach", emailVerified: true }).returning();
    await db.insert(account).values({ id: crypto.randomUUID(), accountId: id, providerId: "credential", userId: id, password: await ctx.password.hash(demoPassword()) });
  }
  const userId = u!.id;
  const [p] = await db.select().from(coachProfiles).where(eq(coachProfiles.userId, userId)).limit(1);
  if (!p) {
    const now = new Date();
    await db.insert(coachProfiles).values({
      userId, role: "coach", aiMode: "managed", creditsBalance: DEMO_CREDITS, registrationAcceptedAt: now, agreementVersion: "demo",
      ethicsAcknowledgedAt: now, notSafetyToolAcknowledgedAt: now, aiTermsConfirmedAt: now, aiTermsProvider: "anthropic", brandName: "Demo practice",
    });
  }
  const actor = { userId, role: "coach" as const, ip: null };
  let [c] = await db.select().from(coachees).where(and(eq(coachees.coachId, userId), eq(coachees.status, EXAMPLE_STATUS), isNull(coachees.deletedAt))).limit(1);
  if (!c) {
    const id = await loadExampleCoachee(db, getCipher(), actor);
    await addDemoExtras(db, userId, id);
    [c] = await db.select().from(coachees).where(eq(coachees.id, id)).limit(1);
  }
  return { userId, coacheeId: c!.id };
}

/** What only the demo needs: practice switched on and agreed, and one finished practice conversation to read. */
async function addDemoExtras(db: Db, coachId: string, coacheeId: string) {
  const cipher = getCipher();
  await db.update(coachees).set({
    practiceEnabled: true, practiceWeekly: 3, practiceMinutes: 5, practiceConsentAt: new Date(), practiceConsentVersion: CONSENT_VERSION,
    practiceScenarios: [{ id: crypto.randomUUID(), personaName: "Sam", mood: "neutral", voice: "marin", scenario: "Sam leads the team that runs the month-end close. You need to tell Sam you will step in if two checkpoints are missed, without it sounding like you do not trust Sam." }],
    preferredName: "John", jobTitle: "Group Finance Director", jobLevel: "director",
  } as never).where(eq(coachees.id, coacheeId));
  // Sample anonymous ratings so the Feedback page has something to show. Seeded once: they hold no coachee link and survive resets.
  const [hasFb] = await db.select({ id: sessionFeedback.id }).from(sessionFeedback).where(eq(sessionFeedback.coachId, coachId)).limit(1);
  if (!hasFb) {
    const month = new Date().toISOString().slice(0, 7), batchId = crypto.randomUUID(), releasedAt = new Date();
    const mk = (overall: number, listening: number, challenge: number, usefulness: number, helped: string[], tryMore: string[]) => ({ coachId, month, ratings: { overall, listening, challenge, usefulness }, helped, tryMore, batchId, releasedAt });
    await db.insert(sessionFeedback).values([
      mk(5, 5, 4, 5, ["Felt listened to", "Clear next steps", "Safe to be honest"], ["More challenge"]),
      mk(4, 5, 3, 4, ["Felt listened to", "Made me think differently"], ["More practical tools", "More challenge"]),
      mk(5, 4, 4, 5, ["Clear next steps", "Good use of our time"], ["More follow-up between sessions"]),
      mk(4, 5, 4, 4, ["Made me think differently", "Safe to be honest"], ["More time to think"]),
    ]);
  }
  const day = 86_400_000, at = new Date(Date.now() - 2 * day);
  await db.insert(coachMessages).values([
    { coacheeId, coachId, sender: "coachee", bodyEnc: cipher.encrypt("Quick one before Thursday: I wrote down my question for day two, like we agreed."), readAt: new Date(Date.now() - day), createdAt: new Date(Date.now() - 1.5 * day) },
    { coacheeId, coachId, sender: "coach", bodyEnc: cipher.encrypt("That is a good move. Bring it on Thursday and we will test it."), readAt: new Date(Date.now() - day), createdAt: new Date(Date.now() - 1.4 * day) },
    { coacheeId, coachId, sender: "coachee", bodyEnc: cipher.encrypt("Will do. One thing worries me: month end falls in the same week."), createdAt: new Date(Date.now() - 3 * 3_600_000) },
  ]);
  await db.insert(rehearsals).values({
    coacheeId, coachId, personaName: "Sam", scenario: "Sam leads the team that runs the month-end close. You are telling Sam how you want to work together on the next close.", mood: "neutral", voice: "marin",
    maxMinutes: 5, status: "ended", consentAt: at, startedAt: at, endedAt: new Date(at.getTime() + 4 * 60_000), seconds: 240, standing: true,
    summaryEnc: cipher.encrypt(PRACTICE_SUMMARY), summarySharedAt: at, transcriptEnc: cipher.encrypt(JSON.stringify(PRACTICE_TRANSCRIPT)),
    retainUntil: new Date(Date.now() + 90 * day), expiresAt: new Date(Date.now() + 90 * day), createdAt: at,
  });
}

/** A fresh private link for the demo coachee. It expires in 3 days; old ones are cleared. */
export async function demoCoacheeLink(db: Db): Promise<string> {
  const { userId, coacheeId } = await ensureDemoCoach(db);
  const token = randomBytes(24).toString("base64url");
  await db.delete(coacheeAccess).where(and(eq(coacheeAccess.coacheeId, coacheeId)));
  await db.insert(coacheeAccess).values({ coacheeId, coachId: userId, tokenHash: sha256Hex(token), expiresAt: new Date(Date.now() + 3 * 86_400_000) });
  return token;
}

/** Nightly: put the demo back exactly as it was, with fresh credits. */
export async function resetDemo(db: Db): Promise<void> {
  const [u] = await db.select().from(user).where(eq(user.email, DEMO_COACH_EMAIL)).limit(1);
  if (u) {
    const cs = await db.select({ id: coachees.id }).from(coachees).where(eq(coachees.coachId, u.id));
    for (const c of cs) await deleteCoachee(db, getStorage(db, getCipher()), u.id, c.id).catch(() => undefined);
    await db.update(coachProfiles).set({ creditsBalance: DEMO_CREDITS }).where(eq(coachProfiles.userId, u.id));
  }
  await ensureDemoCoach(db);
}
