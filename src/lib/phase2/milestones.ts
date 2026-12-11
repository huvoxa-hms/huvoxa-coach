import { and, asc, desc, eq, notInArray } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coacheeNotes, commitments, experimentCheckins, goals, rehearsals, sessions } from "@/lib/db/schema";

export type Milestone = { key: string; title: string; detail: string; at: Date | null };

/** Moments worth celebrating, worked out from what the coachee has actually done. Nothing is stored. */
export async function milestonesFor(db: Db, coacheeId: string): Promise<Milestone[]> {
  const held = await db.select({ at: sessions.scheduledAt, created: sessions.createdAt }).from(sessions)
    .where(and(eq(sessions.coacheeId, coacheeId), notInArray(sessions.status, ["planned", "briefed", "consented"]))).orderBy(asc(sessions.number));
  const [goal] = await db.select({ at: goals.createdAt }).from(goals).where(eq(goals.coacheeId, coacheeId)).orderBy(asc(goals.createdAt)).limit(1);
  const kept = await db.select({ id: commitments.id }).from(commitments).where(and(eq(commitments.coacheeId, coacheeId), eq(commitments.status, "kept")));
  const [lastCheck] = await db.select({ at: experimentCheckins.createdAt }).from(experimentCheckins).where(eq(experimentCheckins.coacheeId, coacheeId)).orderBy(desc(experimentCheckins.createdAt)).limit(1);
  const [refl] = await db.select({ at: coacheeNotes.createdAt }).from(coacheeNotes).where(and(eq(coacheeNotes.coacheeId, coacheeId), eq(coacheeNotes.kind, "reflection"))).orderBy(asc(coacheeNotes.createdAt)).limit(1);
  const [prac] = await db.select({ at: rehearsals.startedAt }).from(rehearsals).where(and(eq(rehearsals.coacheeId, coacheeId), eq(rehearsals.status, "ended"))).orderBy(asc(rehearsals.startedAt)).limit(1);
  const d = (i: number) => held[i] ? (held[i]!.at ?? held[i]!.created) : null;
  return [
    { key: "goal", title: "You set your goal", detail: "Knowing where you are heading is half the journey.", at: goal?.at ?? null },
    { key: "s1", title: "Your first session", detail: "The conversation that started it all.", at: d(0) },
    { key: "exp", title: "First experiment kept", detail: "You tried something new at work and followed through.", at: kept.length ? (lastCheck?.at ?? new Date()) : null },
    { key: "refl", title: "First reflection", detail: "You paused to learn from a real moment.", at: refl?.at ?? null },
    { key: "prac", title: "First practice in the studio", detail: "You rehearsed out loud before the real thing.", at: prac?.at ?? null },
    { key: "s5", title: "Five sessions", detail: "Real change comes from showing up. You did.", at: d(4) },
    { key: "s10", title: "Ten sessions", detail: "A serious commitment to your growth.", at: d(9) },
  ];
}
