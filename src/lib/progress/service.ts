import { and, asc, desc, eq, inArray, isNull, lt } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coacheeActivities, coachees, commitments, debriefs, goalRatings, questionnaireResponses, sessions } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import type { Cipher } from "@/lib/security/crypto";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";
import { openAccess } from "@/lib/phase2/coachee-app";
import { getActivity } from "@/lib/model/activities";
import { unreadFromCoachees } from "@/lib/messages/service";

const DAY = 86_400_000;

/* ---------- Goal confidence (0 to 10) ---------- */
export async function addGoalRating(db: Db, coacheeId: string, rating: number, source: "coachee" | "coach") {
  if (!Number.isInteger(rating) || rating < 0 || rating > 10) throw new Error("Choose a number from 0 to 10");
  await db.insert(goalRatings).values({ coacheeId, rating, source });
}
export async function rateGoalByLink(db: Db, token: string, rating: number) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  await addGoalRating(db, o.coachee.id, rating, "coachee");
}
export async function rateGoalByCoach(db: Db, actor: Actor, coacheeId: string, rating: number) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  await addGoalRating(db, c.id, rating, "coach");
}
export const listGoalRatings = (db: Db, coacheeId: string) => db.select().from(goalRatings).where(eq(goalRatings.coacheeId, coacheeId)).orderBy(asc(goalRatings.createdAt));

/* ---------- Activities ---------- */
export async function assignActivity(db: Db, actor: Actor, coacheeId: string, activityId: string, dueInDays: number | null) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  if (!getActivity(activityId)) throw new Error("Choose an activity from the list");
  await db.insert(coacheeActivities).values({ coacheeId: c.id, coachId: actor.userId, activityId, dueOn: dueInDays ? new Date(Date.now() + dueInDays * DAY) : null });
  await audit(db, { actorId: actor.userId, action: "activity.assigned", entity: "coachee", entityId: c.id, coacheeId: c.id, meta: { activityId } });
}
export async function removeActivity(db: Db, actor: Actor, coacheeId: string, id: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  await db.delete(coacheeActivities).where(and(eq(coacheeActivities.id, id), eq(coacheeActivities.coacheeId, c.id), eq(coacheeActivities.status, "assigned")));
}
export async function completeActivity(db: Db, cipher: Cipher, token: string, id: string, reflection: string) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  const text = reflection.trim();
  if (text.length > 4000) throw new Error("Keep it under 4000 characters");
  await db.update(coacheeActivities).set({ status: "done", doneAt: new Date(), reflectionEnc: text ? cipher.encrypt(text) : null })
    .where(and(eq(coacheeActivities.id, id), eq(coacheeActivities.coacheeId, o.coachee.id), eq(coacheeActivities.status, "assigned")));
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: "activity.completed", entity: "coachee", entityId: o.coachee.id, coacheeId: o.coachee.id });
}
export async function activitiesForCoachee(db: Db, token: string) {
  const o = await openAccess(db, token);
  if (!o) return [];
  const rows = await db.select().from(coacheeActivities).where(eq(coacheeActivities.coacheeId, o.coachee.id)).orderBy(desc(coacheeActivities.createdAt));
  return rows.map((r) => ({ id: r.id, status: r.status, dueOn: r.dueOn, def: getActivity(r.activityId) })).filter((r) => r.def);
}
export async function activitiesForCoach(db: Db, cipher: Cipher, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const rows = await db.select().from(coacheeActivities).where(eq(coacheeActivities.coacheeId, c.id)).orderBy(desc(coacheeActivities.createdAt));
  return rows.map((r) => ({ id: r.id, status: r.status, dueOn: r.dueOn, doneAt: r.doneAt, reflection: r.reflectionEnc ? cipher.decrypt(r.reflectionEnc) : "", def: getActivity(r.activityId) })).filter((r) => r.def);
}

/* ---------- Needs attention (rules, no AI) ---------- */
export type Attention = { coacheeId: string; label: string; items: string[] };

export async function needsAttention(db: Db, coachId: string, now = new Date()): Promise<Attention[]> {
  const cs = await db.select().from(coachees).where(and(eq(coachees.coachId, coachId), isNull(coachees.deletedAt)));
  if (!cs.length) return [];
  const ids = cs.map((c) => c.id);
  const [cms, qs, acts, ss] = await Promise.all([
    db.select().from(commitments).where(and(inArray(commitments.coacheeId, ids), eq(commitments.status, "open"), lt(commitments.dueOn, now))),
    db.select().from(questionnaireResponses).where(and(inArray(questionnaireResponses.coacheeId, ids), eq(questionnaireResponses.status, "assigned"), lt(questionnaireResponses.assignedAt, new Date(now.getTime() - 5 * DAY)))),
    db.select().from(coacheeActivities).where(and(inArray(coacheeActivities.coacheeId, ids), eq(coacheeActivities.status, "assigned"), lt(coacheeActivities.dueOn, now))),
    db.select().from(sessions).where(and(inArray(sessions.coacheeId, ids), eq(sessions.status, "planned"))),
  ]);
  const unread = await unreadFromCoachees(db, coachId);
  const out: Attention[] = [];
  for (const c of cs) {
    const items: string[] = [];
    if (unread[c.id]) items.push(`${unread[c.id]} unread message${unread[c.id]! > 1 ? "s" : ""}`);
    const oc = cms.filter((x) => x.coacheeId === c.id).length;
    if (oc) items.push(`${oc} experiment${oc > 1 ? "s" : ""} past due`);
    const oq = qs.filter((x) => x.coacheeId === c.id).length;
    if (oq) items.push(`${oq} questionnaire${oq > 1 ? "s" : ""} waiting more than 5 days`);
    const oa = acts.filter((x) => x.coacheeId === c.id).length;
    if (oa) items.push(`${oa} activit${oa > 1 ? "ies" : "y"} past due`);
    for (const s of ss.filter((x) => x.coacheeId === c.id && x.scheduledAt && x.scheduledAt.getTime() - now.getTime() < 3 * DAY && x.scheduledAt.getTime() > now.getTime())) items.push(`Session ${s.number} is within 3 days and has no briefing yet`);
    if (items.length) out.push({ coacheeId: c.id, label: c.label, items });
  }
  return out;
}

/* ---------- Coach growth trend ---------- */
export type GrowthPoint = { label: string; at: Date; openPct: number; coachTalkPct: number; relationship: number; insight: number; change: number; transfer: number };
export async function coachGrowth(db: Db, coachId: string): Promise<GrowthPoint[]> {
  const rows = await db.select({ d: debriefs, s: sessions }).from(debriefs).innerJoin(sessions, eq(sessions.id, debriefs.sessionId)).where(eq(sessions.coachId, coachId)).orderBy(asc(debriefs.createdAt));
  return rows.map(({ d, s }) => {
    const m = d.coachMetrics as { openPct?: number; coachTalkPct?: number };
    const l = d.layerCoverage as Record<string, number>;
    return { label: `S${s.number}`, at: d.createdAt, openPct: Math.round(m.openPct ?? 0), coachTalkPct: Math.round(m.coachTalkPct ?? 0), relationship: l.relationship ?? 0, insight: l.insight ?? 0, change: l.change ?? 0, transfer: l.transfer ?? 0 };
  });
}

export async function ratingsForCoachee(db: Db, token: string) {
  const o = await openAccess(db, token);
  return o ? listGoalRatings(db, o.coachee.id) : [];
}
