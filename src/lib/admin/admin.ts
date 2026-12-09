import { and, count, desc, eq, gte, isNull, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { aiRequests, frameworkRequests, coachInvites, coachProfiles, coachees, creditLedger, sessions, user } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";

/**
 * Administrator tools (spec s2, s10): manage coaches, credits and usage. An administrator is someone whose email is in
 * ADMIN_EMAILS. This is a capability, not a role, so the same person can also coach. Nothing here reads coachee data:
 * usage is counted, never opened.
 */
export const adminEmails = () => (process.env.ADMIN_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
export const isAdminEmail = (email: string) => adminEmails().includes(email.trim().toLowerCase());

export class NotAdmin extends Error {
  constructor() { super("Administrators only"); this.name = "NotAdmin"; }
}
const need = (email: string) => { if (!isAdminEmail(email)) throw new NotAdmin(); };

const clean = (email: string) => {
  const e = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new Error("Enter a valid email address");
  return e;
};

export async function inviteCoach(db: Db, admin: { id: string; email: string }, email: string, startingCredits = 0) {
  need(admin.email);
  const e = clean(email);
  if (!Number.isInteger(startingCredits) || startingCredits < 0 || startingCredits > 10_000) throw new Error("Starting credits must be a whole number from 0 to 10000");
  await db.insert(coachInvites).values({ email: e, invitedBy: admin.id, startingCredits }).onConflictDoUpdate({ target: coachInvites.email, set: { revokedAt: null, startingCredits, invitedBy: admin.id } });
  await audit(db, { actorId: admin.id, action: "coach.invited", entity: "coach_invite", entityId: e, meta: { startingCredits } });
}

export async function revokeCoachInvite(db: Db, admin: { id: string; email: string }, email: string) {
  need(admin.email);
  await db.update(coachInvites).set({ revokedAt: new Date() }).where(eq(coachInvites.email, clean(email)));
  await audit(db, { actorId: admin.id, action: "coach.invite_revoked", entity: "coach_invite", entityId: email });
}

/** Used by sign-up. */
export async function hasCoachInvite(db: Db, email: string) {
  const [i] = await db.select({ id: coachInvites.id }).from(coachInvites).where(and(eq(coachInvites.email, email.trim().toLowerCase()), isNull(coachInvites.revokedAt))).limit(1);
  return !!i;
}

/** At onboarding: gives the invited starting credits once, and records them in the ledger. */
export async function applyInviteOnOnboarding(db: Db, userId: string, email: string) {
  const [i] = await db.select().from(coachInvites).where(and(eq(coachInvites.email, email.trim().toLowerCase()), isNull(coachInvites.usedAt), isNull(coachInvites.revokedAt))).limit(1);
  if (!i) return 0;
  await db.update(coachInvites).set({ usedAt: new Date() }).where(eq(coachInvites.id, i.id));
  if (i.startingCredits > 0) {
    await db.update(coachProfiles).set({ creditsBalance: sql`${coachProfiles.creditsBalance} + ${i.startingCredits}` }).where(eq(coachProfiles.userId, userId));
    await db.insert(creditLedger).values({ coachId: userId, delta: i.startingCredits, reason: "Starting credits", byUser: i.invitedBy });
  }
  return i.startingCredits;
}

export async function grantCredits(db: Db, admin: { id: string; email: string }, coachId: string, amount: number, reason: string) {
  need(admin.email);
  if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 100_000) throw new Error("Enter a whole number of credits, not zero");
  if (!reason.trim()) throw new Error("Give a reason, so the balance can be explained later");
  const [p] = await db.select().from(coachProfiles).where(eq(coachProfiles.userId, coachId)).limit(1);
  if (!p) throw new Error("Coach not found");
  if (amount < 0 && p.creditsBalance + amount < 0) throw new Error("That would take the balance below zero");
  await db.update(coachProfiles).set({ creditsBalance: sql`${coachProfiles.creditsBalance} + ${amount}` }).where(eq(coachProfiles.userId, coachId));
  await db.insert(creditLedger).values({ coachId, delta: amount, reason: reason.trim(), byUser: admin.id });
  await audit(db, { actorId: admin.id, action: "credits.adjusted", entity: "coach_profile", entityId: coachId, meta: { amount } });
}

export async function setSuspended(db: Db, admin: { id: string; email: string }, coachId: string, suspended: boolean) {
  need(admin.email);
  if (coachId === admin.id) throw new Error("You cannot suspend yourself");
  await db.update(coachProfiles).set({ suspendedAt: suspended ? new Date() : null }).where(eq(coachProfiles.userId, coachId));
  await audit(db, { actorId: admin.id, action: suspended ? "coach.suspended" : "coach.reinstated", entity: "coach_profile", entityId: coachId });
}

/** Counts only. No session content, no coachee names, no labels. */
export async function listCoaches(db: Db, admin: { email: string }, days = 30) {
  need(admin.email);
  const since = new Date(Date.now() - days * 86_400_000);
  const coaches = await db.select({ id: user.id, name: user.name, email: user.email, role: coachProfiles.role, mode: coachProfiles.aiMode, balance: coachProfiles.creditsBalance, suspendedAt: coachProfiles.suspendedAt, joined: coachProfiles.createdAt })
    .from(coachProfiles).innerJoin(user, eq(user.id, coachProfiles.userId)).orderBy(desc(coachProfiles.createdAt));
  const out = [];
  for (const c of coaches) {
    const [cl] = await db.select({ n: count() }).from(coachees).where(and(eq(coachees.coachId, c.id), isNull(coachees.deletedAt)));
    const [ss] = await db.select({ n: count() }).from(sessions).where(and(eq(sessions.coachId, c.id), gte(sessions.createdAt, since)));
    const [ai] = await db.select({ n: count(), credits: sql<number>`coalesce(sum(${aiRequests.creditsCharged}),0)::int`, tin: sql<number>`coalesce(sum(${aiRequests.tokensIn}),0)::int`, tout: sql<number>`coalesce(sum(${aiRequests.tokensOut}),0)::int` })
      .from(aiRequests).where(and(eq(aiRequests.coachId, c.id), gte(aiRequests.createdAt, since)));
    out.push({ ...c, coachees: cl!.n, sessions: ss!.n, aiRequests: ai!.n, creditsUsed: ai!.credits, tokensIn: ai!.tin, tokensOut: ai!.tout });
  }
  return out;
}

export async function listInvites(db: Db, admin: { email: string }) {
  need(admin.email);
  return db.select().from(coachInvites).where(isNull(coachInvites.revokedAt)).orderBy(desc(coachInvites.createdAt));
}

/** Coaches' requests for an interpretation framework (spec s20). Admin sees the tool name and note, nothing about coachees. */
export const FRAMEWORK_STATUSES = ["open", "in_progress", "done"] as const;

export async function listFrameworkRequests(db: Db, admin: { email: string }) {
  need(admin.email);
  return db
    .select({ id: frameworkRequests.id, toolName: frameworkRequests.toolName, note: frameworkRequests.note, status: frameworkRequests.status, createdAt: frameworkRequests.createdAt, coachName: user.name })
    .from(frameworkRequests)
    .innerJoin(user, eq(user.id, frameworkRequests.coachId))
    .orderBy(desc(frameworkRequests.createdAt));
}

export async function setFrameworkRequestStatus(db: Db, admin: { email: string; id: string }, id: string, status: string) {
  need(admin.email);
  if (!(FRAMEWORK_STATUSES as readonly string[]).includes(status)) throw new Error("Unknown status");
  const done = await db.update(frameworkRequests).set({ status }).where(eq(frameworkRequests.id, id)).returning();
  if (!done[0]) throw new Error("Request not found");
  await audit(db, { actorId: admin.id, action: "framework_request.status", entity: "framework_request", entityId: id, meta: { status } });
}
