import { randomBytes } from "node:crypto";
import { and, asc, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coacheeActivities, coachees, commitments, goalRatings, goals, sessions, sponsorLinks } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import { sha256Hex } from "@/lib/security/crypto";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";

const DAYS = 60;

/** The coach must confirm the coachee has agreed to a sponsor seeing a progress summary. The link is shown once. */
export async function createSponsorLink(db: Db, actor: Actor, coacheeId: string, coacheeAgreed: boolean) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  if (!coacheeAgreed) throw new Error("Confirm that the coachee has agreed to share a progress summary with their sponsor");
  const token = randomBytes(24).toString("base64url");
  await db.insert(sponsorLinks).values({ coacheeId: c.id, coachId: actor.userId, tokenHash: sha256Hex(token), coacheeAgreedAt: new Date(), expiresAt: new Date(Date.now() + DAYS * 86_400_000) });
  await audit(db, { actorId: actor.userId, action: "sponsor_link.created", entity: "coachee", entityId: c.id, coacheeId: c.id, ip: actor.ip });
  return { token, expiresInDays: DAYS };
}

export async function revokeSponsorLinks(db: Db, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  await db.update(sponsorLinks).set({ revokedAt: new Date() }).where(and(eq(sponsorLinks.coacheeId, c.id), isNull(sponsorLinks.revokedAt)));
  await audit(db, { actorId: actor.userId, action: "sponsor_link.revoked", entity: "coachee", entityId: c.id, coacheeId: c.id });
}

/** What a sponsor may see: the goal, confidence over time, and counts. No session content, notes, assessments or 360 detail. */
export async function sponsorSummary(db: Db, token: string) {
  const [l] = await db.select().from(sponsorLinks).where(and(eq(sponsorLinks.tokenHash, sha256Hex(token)), isNull(sponsorLinks.revokedAt), gt(sponsorLinks.expiresAt, new Date()))).limit(1);
  if (!l) return null;
  const [c] = await db.select().from(coachees).where(and(eq(coachees.id, l.coacheeId), isNull(coachees.deletedAt))).limit(1);
  if (!c) return null;
  const [goal] = await db.select().from(goals).where(eq(goals.coacheeId, c.id)).limit(1);
  const [ratings, cms, acts, sess] = await Promise.all([
    db.select().from(goalRatings).where(eq(goalRatings.coacheeId, c.id)).orderBy(asc(goalRatings.createdAt)),
    db.select({ status: commitments.status }).from(commitments).where(eq(commitments.coacheeId, c.id)),
    db.select({ status: coacheeActivities.status }).from(coacheeActivities).where(eq(coacheeActivities.coacheeId, c.id)),
    db.select({ status: sessions.status }).from(sessions).where(eq(sessions.coacheeId, c.id)),
  ]);
  await audit(db, { actorId: null, action: "sponsor_link.viewed", entity: "coachee", entityId: c.id, coacheeId: c.id });
  return {
    goal: goal?.text ?? null,
    confidence: ratings.map((r) => ({ at: r.createdAt, rating: r.rating })),
    sessionsHeld: sess.filter((s) => s.status === "analysed" || s.status === "closed" || s.status === "notes_only").length,
    experiments: { kept: cms.filter((x) => x.status === "kept").length, notKept: cms.filter((x) => x.status === "not_kept").length, open: cms.filter((x) => x.status === "open").length },
    activities: { done: acts.filter((a) => a.status === "done").length, total: acts.length },
    expiresAt: l.expiresAt,
  };
}
