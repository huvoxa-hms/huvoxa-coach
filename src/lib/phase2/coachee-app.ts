import { randomBytes } from "node:crypto";
import { brandOf } from "@/lib/brand/service";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coacheeAccess, coacheeFeedback, coacheeNotes, coachees, commitments, debriefs, experimentCheckins, goalEvidence, goals, sessions, user } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import { sha256Hex, type Cipher } from "@/lib/security/crypto";
import { releasedAdvice } from "./between";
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

export async function addNote(db: Db, cipher: Cipher, token: string, input: { text: string; kind: "note" | "topic"; share: boolean; reflection?: boolean }) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  const text = input.text.trim();
  if (!text) throw new Error("Write something first");
  if (text.length > 4000) throw new Error("Keep it under 4000 characters");
  // A topic for the next session exists to be seen by the coach, so it is always shared.
  const shared = input.kind === "topic" || input.share || !!input.reflection;
  await db.insert(coacheeNotes).values({ coacheeId: o.coachee.id, kind: input.reflection ? "reflection" : input.kind, textEnc: cipher.encrypt(text), sharedAt: shared ? new Date() : null });
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: "coachee_note.added", entity: "coachee", entityId: o.coachee.id, coacheeId: o.coachee.id, meta: { kind: input.reflection ? "reflection" : input.kind, shared } });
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

export const CHECKIN_OUTCOMES = ["tried", "hard", "not_yet"] as const;
export type CheckinOutcome = (typeof CHECKIN_OUTCOMES)[number];

/** "How did it go?" between sessions. The coach sees the outcome in the next briefing. */
export async function checkIn(db: Db, token: string, commitmentId: string, outcome: string) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  if (!(CHECKIN_OUTCOMES as readonly string[]).includes(outcome)) throw new Error("Choose how it went");
  const [c] = await db.select().from(commitments).where(and(eq(commitments.id, commitmentId), eq(commitments.coacheeId, o.coachee.id))).limit(1);
  if (!c) throw new Error("Experiment not found");
  await db.insert(experimentCheckins).values({ commitmentId, coacheeId: o.coachee.id, outcome });
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: "experiment.checkin", entity: "commitment", entityId: commitmentId, coacheeId: o.coachee.id, meta: { outcome } });
}

/** One wording for an experiment's state, used on Home, My journey, the report and the coach app. */
export const expState = (status: string): { label: string; tone: "ok" | "warn" | "" } =>
  status === "kept" || status === "done" ? { label: "Kept", tone: "ok" } : status === "not_kept" ? { label: "Not kept", tone: "warn" } : { label: "In progress", tone: "" };

/** A fuller check-in: how it went, what happened, what made it hard. Both notes are encrypted. */
export async function checkInWithNote(db: Db, cipher: Cipher, token: string, commitmentId: string, input: { outcome: string; happened?: string; hard?: string; decidedBy?: string; measure?: string }) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  if (!(CHECKIN_OUTCOMES as readonly string[]).includes(input.outcome)) throw new Error("Choose how it went");
  const [c] = await db.select().from(commitments).where(and(eq(commitments.id, commitmentId), eq(commitments.coacheeId, o.coachee.id))).limit(1);
  if (!c) throw new Error("Experiment not found");
  const h = input.happened?.trim().slice(0, 600), d = input.hard?.trim().slice(0, 400);
  await db.insert(experimentCheckins).values({ commitmentId, coacheeId: o.coachee.id, outcome: input.outcome, happenedEnc: h ? cipher.encrypt(h) : null, hardEnc: d ? cipher.encrypt(d) : null,
    decidedBy: ["me", "them", "together"].includes(input.decidedBy ?? "") ? input.decidedBy : null,
    measureValue: /^\d{1,4}$/.test((input.measure ?? "").trim()) ? Number(input.measure) : null });
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: "experiment.checkin", entity: "commitment", entityId: commitmentId, coacheeId: o.coachee.id, meta: { outcome: input.outcome } });
}

/** What changed at work, in the coachee's own words. The coach sees it labelled as added by the coachee, and decides what goes further. */
export async function addCoacheeEvidence(db: Db, cipher: Cipher, token: string, input: { kind: string; result: string; note: string }) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  if (!["behaviour", "stakeholder", "outcome"].includes(input.kind)) throw new Error("Choose what kind of change this is");
  if (!["better", "same", "worse", "mixed"].includes(input.result)) throw new Error("Choose how it went");
  const note = input.note.trim();
  if (note.length < 3) throw new Error("Write a short line about what you saw");
  await db.insert(goalEvidence).values({ coacheeId: o.coachee.id, kind: input.kind, result: input.result, noteEnc: cipher.encrypt(note.slice(0, 600)), source: "Added by coachee", observedOn: new Date() });
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: "evidence.added_by_coachee", entity: "goal_evidence", entityId: o.coachee.id, coacheeId: o.coachee.id });
}

export async function myEvidence(db: Db, cipher: Cipher, token: string) {
  const o = await openAccess(db, token);
  if (!o) return [];
  const rows = await db.select().from(goalEvidence).where(and(eq(goalEvidence.coacheeId, o.coachee.id), eq(goalEvidence.source, "Added by coachee"))).orderBy(desc(goalEvidence.observedOn)).limit(12);
  return rows.map((r) => { let note = ""; try { note = cipher.decrypt(r.noteEnc); } catch { /* unreadable */ } return { id: r.id, kind: r.kind, result: r.result, note, at: r.observedOn }; });
}

export type ExpResults = { total: number; didIt: number; decided: { asked: number; byThem: number }; measure: { label: string; first: number; latest: number; n: number } | null };

/** The three results the coachee and coach both see, counted from the same check-ins. */
export function experimentResults(rows: { outcome: string; decidedBy: string | null; measureValue: number | null; createdAt: Date }[], measureLabel: string | null): ExpResults {
  const total = rows.length;
  const didIt = rows.filter((r) => r.outcome === "tried" || r.outcome === "hard").length;
  const asked = rows.filter((r) => r.decidedBy).length;
  const byThem = rows.filter((r) => r.decidedBy === "them" || r.decidedBy === "together").length;
  const nums = rows.filter((r) => r.measureValue !== null).sort((a, b) => +a.createdAt - +b.createdAt);
  return { total, didIt, decided: { asked, byThem }, measure: measureLabel && nums.length ? { label: measureLabel, first: nums[0]!.measureValue!, latest: nums.at(-1)!.measureValue!, n: nums.length } : null };
}

const DAY = 86_400_000;
export type Nudge = { id: string; text: string; kind: "checkin" | "topic" | "note"; commitmentId?: string };

/**
 * Between-session prompts, by rules from what the coachee has and has not done. No AI, no advice the coach has not seen:
 * they point the coachee back at their own plan. In-app only for now (no push).
 */
export function buildNudges(input: {
  now: Date;
  experiments: { id: string; action: string; lastCheckin: Date | null; createdAt: Date; status: string }[];
  topicsSinceLastFeedback: number;
  lastNoteAt: Date | null;
  hasFeedback: boolean;
}): Nudge[] {
  const out: Nudge[] = [];
  for (const e of input.experiments) {
    if (e.status !== "open") continue;
    const since = e.lastCheckin ?? e.createdAt;
    if (input.now.getTime() - since.getTime() >= 3 * DAY) out.push({ id: `c-${e.id}`, kind: "checkin", commitmentId: e.id, text: `How did this go: ${e.action}?` });
  }
  if (input.hasFeedback && input.topicsSinceLastFeedback === 0) out.push({ id: "topic", kind: "topic", text: "Anything you want to bring to your next session?" });
  if (!input.lastNoteAt || input.now.getTime() - input.lastNoteAt.getTime() >= 7 * DAY) out.push({ id: "note", kind: "note", text: "Capture one thing that happened this week while you remember it." });
  return out.slice(0, 3);
}

/** Loads what the prompt rules need. Shared by the page and the reminder job, so both say the same thing. */
export async function computeNudges(db: Db, coacheeId: string): Promise<Nudge[]> {
  const cm = await db.select().from(commitments).where(eq(commitments.coacheeId, coacheeId)).orderBy(desc(commitments.createdAt)).limit(20);
  const notes = await db.select().from(coacheeNotes).where(eq(coacheeNotes.coacheeId, coacheeId)).orderBy(desc(coacheeNotes.createdAt)).limit(100);
  const fb = await db.select({ at: coacheeFeedback.createdAt }).from(coacheeFeedback).where(and(eq(coacheeFeedback.coacheeId, coacheeId), gt(coacheeFeedback.approvedAt, new Date(0)))).orderBy(desc(coacheeFeedback.createdAt));
  const cks = await db.select().from(experimentCheckins).where(eq(experimentCheckins.coacheeId, coacheeId)).orderBy(desc(experimentCheckins.createdAt));
  const last = new Map<string, Date>();
  for (const k of cks) if (!last.has(k.commitmentId)) last.set(k.commitmentId, k.createdAt);
  const lastFb = fb[0]?.at ?? null;
  return buildNudges({
    now: new Date(),
    experiments: cm.map((c) => ({ id: c.id, action: c.action, status: c.status, createdAt: c.createdAt, lastCheckin: last.get(c.id) ?? null })),
    topicsSinceLastFeedback: notes.filter((n) => n.kind === "topic" && (!lastFb || n.createdAt > lastFb)).length,
    lastNoteAt: notes.find((n) => n.kind === "note" || n.kind === "reflection")?.createdAt ?? null,
    hasFeedback: fb.length > 0,
  });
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
  const checkins = await db.select().from(experimentCheckins).where(eq(experimentCheckins.coacheeId, id)).orderBy(desc(experimentCheckins.createdAt));
  const lastBy = new Map<string, (typeof checkins)[number]>();
  for (const k of checkins) if (!lastBy.has(k.commitmentId)) lastBy.set(k.commitmentId, k);
  const nudges = await computeNudges(db, id);
  const advice = await releasedAdvice(db, cipher, id);
  const brand = await brandOf(db, o.access.coachId, cipher);
  return {
    brand,
    coachName: coach?.name ?? "Your coach",
    goal: goal ? { measureLabel: goal.measureLabel, text: goal.text, behaviour: goal.evidenceBehaviour, perception: goal.evidencePerception, impact: goal.evidenceImpact } : null,
    results: experimentResults(checkins, goal?.measureLabel ?? null),
    experiments: cm.map((c) => ({ id: c.id, trigger: c.trigger, action: c.action, fallback: c.fallback, status: c.status, lastCheckin: lastBy.get(c.id)?.outcome ?? null, lastCheckinAt: lastBy.get(c.id)?.createdAt ?? null })),
    nudges,
    advice,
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
