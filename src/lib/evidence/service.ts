import { and, asc, desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { commitments, experimentCheckins, goalEvidence, goals } from "@/lib/db/schema";
import type { Cipher } from "@/lib/security/crypto";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";
import { audit } from "@/lib/security/audit";

export const KINDS = ["behaviour", "stakeholder", "outcome"] as const;
export const RESULTS = ["better", "same", "worse", "mixed"] as const;
export type Kind = (typeof KINDS)[number];
export type Result = (typeof RESULTS)[number];
export type EvidenceRow = { id: string; kind: Kind; result: Result; note: string; source: string | null; observedOn: Date; shareable: boolean };

/** Record one piece of evidence. Mixed results are first-class: "better" and "worse" are not the only answers. */
export async function addEvidence(db: Db, cipher: Cipher, actor: Actor, coacheeId: string, input: { kind: string; result: string; note: string; source?: string; observedOn?: Date }) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  if (!(KINDS as readonly string[]).includes(input.kind)) throw new Error("Choose what kind of evidence this is");
  if (!(RESULTS as readonly string[]).includes(input.result)) throw new Error("Choose how it went");
  const note = input.note.trim();
  if (note.length < 3) throw new Error("Write a short note about what you saw or heard");
  const [row] = await db.insert(goalEvidence).values({
    coacheeId: c.id, kind: input.kind, result: input.result, noteEnc: cipher.encrypt(note.slice(0, 600)),
    source: input.source?.trim().slice(0, 80) || null, observedOn: input.observedOn ?? new Date(),
  }).returning();
  await audit(db, { actorId: actor.userId, action: "evidence.added", entity: "goal_evidence", entityId: row!.id, coacheeId: c.id });
}

export async function listEvidence(db: Db, cipher: Cipher, actor: Actor, coacheeId: string): Promise<EvidenceRow[]> {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const rows = await db.select().from(goalEvidence).where(eq(goalEvidence.coacheeId, c.id)).orderBy(desc(goalEvidence.observedOn));
  return rows.map((r) => {
    let note = "";
    try { note = cipher.decrypt(r.noteEnc); } catch { /* unreadable */ }
    return { id: r.id, kind: r.kind as Kind, result: r.result as Result, note, source: r.source, observedOn: r.observedOn, shareable: r.shareable };
  });
}

/** The coach decides, item by item, what a sponsor may see. Nothing is shared by default. */
export async function setShareable(db: Db, actor: Actor, coacheeId: string, evidenceId: string, on: boolean) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  await db.update(goalEvidence).set({ shareable: on }).where(and(eq(goalEvidence.id, evidenceId), eq(goalEvidence.coacheeId, c.id)));
  await audit(db, { actorId: actor.userId, action: on ? "evidence.approved_for_sponsor" : "evidence.withdrawn_from_sponsor", entity: "goal_evidence", entityId: evidenceId, coacheeId: c.id });
}

export async function removeEvidence(db: Db, actor: Actor, coacheeId: string, evidenceId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  await db.delete(goalEvidence).where(and(eq(goalEvidence.id, evidenceId), eq(goalEvidence.coacheeId, c.id)));
}

/** Baseline (where they start) and the date the coach will review change. */
export async function saveBaseline(db: Db, cipher: Cipher, actor: Actor, coacheeId: string, baseline: string, measureLabel: string, reviewOn: Date | null) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const [g] = await db.select({ id: goals.id }).from(goals).where(and(eq(goals.coacheeId, c.id), eq(goals.status, "active"))).orderBy(desc(goals.createdAt)).limit(1);
  if (!g) throw new Error("Agree the goal first, then record where the coachee starts");
  await db.update(goals).set({ baselineEnc: baseline.trim() ? cipher.encrypt(baseline.trim().slice(0, 600)) : null, measureLabel: measureLabel.trim().slice(0, 60) || null, reviewOn }).where(eq(goals.id, g.id));
}

export async function loadBaseline(db: Db, cipher: Cipher, coacheeId: string): Promise<{ baseline: string; reviewOn: Date | null; measureLabel: string | null } | null> {
  const [g] = await db.select().from(goals).where(and(eq(goals.coacheeId, coacheeId), eq(goals.status, "active"))).orderBy(desc(goals.createdAt)).limit(1);
  if (!g) return null;
  let baseline = "";
  try { baseline = g.baselineEnc ? cipher.decrypt(g.baselineEnc) : ""; } catch { /* unreadable */ }
  return { baseline, reviewOn: g.reviewOn, measureLabel: g.measureLabel };
}

/** What the coachee wrote in their latest check-ins, decrypted for the coach only. Never stored inside the briefing. */
export async function recentCheckinNotes(db: Db, cipher: Cipher, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const rows = await db.select().from(experimentCheckins).where(eq(experimentCheckins.coacheeId, c.id)).orderBy(desc(experimentCheckins.createdAt)).limit(5);
  const dec = (v: string | null) => { if (!v) return ""; try { return cipher.decrypt(v); } catch { return ""; } };
  return rows.map((r) => ({ outcome: r.outcome, at: r.createdAt, happened: dec(r.happenedEnc), hard: dec(r.hardEnc) })).filter((r) => r.happened || r.hard);
}

/** Live view of every experiment with its latest check-in and the earlier ones, so the brief never contradicts the newest account. */
export async function liveCommitments(db: Db, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const cm = await db.select().from(commitments).where(eq(commitments.coacheeId, c.id)).orderBy(desc(commitments.createdAt));
  const ck = await db.select().from(experimentCheckins).where(eq(experimentCheckins.coacheeId, c.id)).orderBy(desc(experimentCheckins.createdAt));
  return cm.map((m) => {
    const mine = ck.filter((k) => k.commitmentId === m.id);
    return { id: m.id, trigger: m.trigger, action: m.action, status: m.status, latest: mine[0] ? { outcome: mine[0].outcome, at: mine[0].createdAt, decidedBy: mine[0].decidedBy } : null, earlier: mine.slice(1, 3).map((k) => ({ outcome: k.outcome, at: k.createdAt })) };
  });
}

/** The coach agrees an experiment outside a session (for example by message or in a call that was not recorded). */
export async function addExperiment(db: Db, actor: Actor, coacheeId: string, input: { trigger: string; action: string; fallback?: string }) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const trigger = input.trigger.trim().slice(0, 200), action = input.action.trim().slice(0, 300);
  if (trigger.length < 3 || action.length < 3) throw new Error("Write when it happens and what they will do");
  const [row] = await db.insert(commitments).values({ coacheeId: c.id, trigger, action, fallback: input.fallback?.trim().slice(0, 200) || null }).returning({ id: commitments.id });
  await audit(db, { actorId: actor.userId, action: "experiment.agreed", entity: "commitment", entityId: row!.id, coacheeId: c.id });
}

/** The coach closes an experiment as kept or not kept, or reopens it. The coachee sees the same word on every screen. */
export async function setExperimentStatus(db: Db, actor: Actor, coacheeId: string, commitmentId: string, status: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  if (!["open", "kept", "not_kept"].includes(status)) throw new Error("Choose open, kept or not kept");
  await db.update(commitments).set({ status }).where(and(eq(commitments.id, commitmentId), eq(commitments.coacheeId, c.id)));
  await audit(db, { actorId: actor.userId, action: "experiment.status_set", entity: "commitment", entityId: commitmentId, coacheeId: c.id, meta: { status } });
}
