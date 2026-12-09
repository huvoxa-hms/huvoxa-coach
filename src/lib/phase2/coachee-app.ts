import { randomBytes } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coacheeAccess, coacheeFeedback, coacheeNotes, coachees, commitments, debriefs, goals, sessions, user } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import { sha256Hex, type Cipher } from "@/lib/security/crypto";
import { requireOwnCoachee, requireOwnSession, type Actor } from "@/lib/security/access";

/**
 * The coachee's own phone page (spec s18). Reached by a private link, no account.
 * They see their goal, experiments and approved feedback, keep private notes, add topics for the next session,
 * and choose what to send to the coach. They never see the coach's performance scores or session analysis.
 */
const DAYS = 90;

export async function createCoacheeAccess(db: Db, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const token = randomBytes(24).toString("base64url");
  await db.insert(coacheeAccess).values({ coacheeId: c.id, coachId: actor.userId, tokenHash: sha256Hex(token), expiresAt: new Date(Date.now() + DAYS * 86_400_000) });
  await audit(db, { actorId: actor.userId, action: "coachee_access.created", entity: "coachee", entityId: c.id, coacheeId: c.id, ip: actor.ip });
  return { token, expiresInDays: DAYS };
}

export async function revokeCoacheeAccess(db: Db, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  await db.update(coacheeAccess).set({ revokedAt: new Date() }).where(and(eq(coacheeAccess.coacheeId, c.id), isNull(coacheeAccess.revokedAt)));
  await audit(db, { actorId: actor.userId, action: "coachee_access.revoked", entity: "coachee", entityId: c.id, coacheeId: c.id });
}

/** Every call re-checks the link. Returns the coachee row, or null for an unknown, expired or revoked link. */
export async function openAccess(db: Db, token: string) {
  const [a] = await db.select().from(coacheeAccess).where(and(eq(coacheeAccess.tokenHash, sha256Hex(token)), isNull(coacheeAccess.revokedAt), gt(coacheeAccess.expiresAt, new Date()))).limit(1);
  if (!a) return null;
  const [c] = await db.select().from(coachees).where(and(eq(coachees.id, a.coacheeId), isNull(coachees.deletedAt))).limit(1);
  if (!c) return null;
  await db.update(coacheeAccess).set({ lastUsedAt: new Date() }).where(eq(coacheeAccess.id, a.id));
  return { access: a, coachee: c };
}

export async function addNote(db: Db, cipher: Cipher, token: string, input: { text: string; kind: "note" | "topic"; share: boolean }) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  const text = input.text.trim();
  if (!text) throw new Error("Write something first");
  if (text.length > 4000) throw new Error("Keep it under 4000 characters");
  // A topic for the next session exists to be seen by the coach, so it is always shared.
  const shared = input.kind === "topic" || input.share;
  await db.insert(coacheeNotes).values({ coacheeId: o.coachee.id, kind: input.kind, textEnc: cipher.encrypt(text), sharedAt: shared ? new Date() : null });
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: "coachee_note.added", entity: "coachee", entityId: o.coachee.id, coacheeId: o.coachee.id, meta: { kind: input.kind, shared } });
}

export async function shareNote(db: Db, token: string, noteId: string) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more");
  await db.update(coacheeNotes).set({ sharedAt: new Date() }).where(and(eq(coacheeNotes.id, noteId), eq(coacheeNotes.coacheeId, o.coachee.id), isNull(coacheeNotes.sharedAt)));
}

export async function deleteNote(db: Db, token: string, noteId: string) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more");
  await db.delete(coacheeNotes).where(and(eq(coacheeNotes.id, noteId), eq(coacheeNotes.coacheeId, o.coachee.id)));
}

/** What the coachee's page shows. Approved feedback only. Never debrief scores, flags or the coach's own feedback. */
export async function coacheeHome(db: Db, cipher: Cipher, token: string) {
  const o = await openAccess(db, token);
  if (!o) return null;
  const id = o.coachee.id;
  const [goal] = await db.select().from(goals).where(and(eq(goals.coacheeId, id), eq(goals.status, "active"))).orderBy(desc(goals.createdAt)).limit(1);
  const cm = await db.select().from(commitments).where(eq(commitments.coacheeId, id)).orderBy(desc(commitments.createdAt)).limit(20);
  const notes = await db.select().from(coacheeNotes).where(eq(coacheeNotes.coacheeId, id)).orderBy(desc(coacheeNotes.createdAt)).limit(100);
  const fb = await db.select({ f: coacheeFeedback, n: sessions.number }).from(coacheeFeedback).innerJoin(sessions, eq(sessions.id, coacheeFeedback.sessionId))
    .where(and(eq(coacheeFeedback.coacheeId, id), gt(coacheeFeedback.approvedAt, new Date(0)))).orderBy(desc(coacheeFeedback.createdAt));
  const [coach] = await db.select({ name: user.name }).from(user).where(eq(user.id, o.access.coachId)).limit(1);
  return {
    coachName: coach?.name ?? "Your coach",
    goal: goal ? { text: goal.text, behaviour: goal.evidenceBehaviour, perception: goal.evidencePerception, impact: goal.evidenceImpact } : null,
    experiments: cm.map((c) => ({ trigger: c.trigger, action: c.action, fallback: c.fallback, status: c.status })),
    notes: notes.map((n) => ({ id: n.id, kind: n.kind, text: cipher.decrypt(n.textEnc), shared: !!n.sharedAt, at: n.createdAt })),
    feedback: fb.map((x) => ({ session: x.n, text: cipher.decrypt(x.f.textEnc) })),
  };
}

/** Coach side: what the coachee chose to send. Private notes are not returned. */
export async function sharedFromCoachee(db: Db, cipher: Cipher, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const rows = await db.select().from(coacheeNotes).where(and(eq(coacheeNotes.coacheeId, c.id))).orderBy(desc(coacheeNotes.createdAt)).limit(50);
  return rows.filter((r) => r.sharedAt).map((r) => ({ id: r.id, kind: r.kind, text: cipher.decrypt(r.textEnc), at: r.createdAt }));
}

/** The coach writes or edits feedback for the coachee and approves it. Until then the coachee sees nothing. */
export async function saveCoacheeFeedback(db: Db, cipher: Cipher, actor: Actor, sessionId: string, text: string, approve: boolean) {
  const s = await requireOwnSession(db, actor, sessionId);
  if (!["analysed", "closed"].includes(s.status)) throw new Error("Write feedback after the debrief is ready");
  const t = text.trim();
  if (!t) throw new Error("Write the feedback first");
  const [d] = await db.select({ id: debriefs.id }).from(debriefs).where(eq(debriefs.sessionId, sessionId)).limit(1);
  if (!d) throw new Error("No debrief for this session");
  const values = { sessionId, coacheeId: s.coacheeId, textEnc: cipher.encrypt(t), approvedAt: approve ? new Date() : null };
  await db.insert(coacheeFeedback).values(values).onConflictDoUpdate({ target: coacheeFeedback.sessionId, set: { textEnc: values.textEnc, approvedAt: values.approvedAt } });
  await audit(db, { actorId: actor.userId, action: approve ? "coachee_feedback.approved" : "coachee_feedback.saved", entity: "session", entityId: sessionId, coacheeId: s.coacheeId, ip: actor.ip });
}

export async function getCoacheeFeedback(db: Db, cipher: Cipher, actor: Actor, sessionId: string) {
  await requireOwnSession(db, actor, sessionId);
  const [f] = await db.select().from(coacheeFeedback).where(eq(coacheeFeedback.sessionId, sessionId)).limit(1);
  return f ? { text: cipher.decrypt(f.textEnc), approved: !!f.approvedAt } : null;
}
