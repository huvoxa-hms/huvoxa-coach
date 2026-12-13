import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { commitments, consents, experimentCheckins, missedItems, recordings, sessions } from "@/lib/db/schema";

export type Review = {
  sessionsDone: number;
  agreed: { id: string; action: string; trigger: string; status: string; dueOn: Date | null }[];
  tried: { tried: number; hard: number; notYet: number };
  unclear: string[];
  consent: { kind: string; granted: boolean }[];
  audioHeld: number;
};

/** Everything the review needs, read from what is already recorded. Nothing here is generated. */
export async function buildReview(db: Db, coacheeId: string): Promise<Review> {
  const sess = await db.select().from(sessions).where(eq(sessions.coacheeId, coacheeId));
  const done = sess.filter((s) => ["analysed", "closed", "notes_only", "awaiting_approval"].includes(s.status)).length;
  const cm = await db.select().from(commitments).where(eq(commitments.coacheeId, coacheeId));
  const ck = await db.select().from(experimentCheckins).where(eq(experimentCheckins.coacheeId, coacheeId));
  const missed = await db.select().from(missedItems).where(and(eq(missedItems.coacheeId, coacheeId), isNull(missedItems.resolvedInSessionId)));
  const cs = await db.select().from(consents).where(eq(consents.coacheeId, coacheeId));
  const ids = sess.map((s) => s.id);
  const recs = ids.length ? await db.select().from(recordings).where(inArray(recordings.sessionId, ids)) : [];
  const kinds = new Map<string, boolean>();
  for (const c of cs) kinds.set(c.kind, (kinds.get(c.kind) ?? false) || !c.withdrawnAt);
  return {
    sessionsDone: done,
    agreed: [...cm].sort((a, b) => +b.createdAt - +a.createdAt).slice(0, 8).map((c) => ({ id: c.id, action: c.action, trigger: c.trigger, status: c.status, dueOn: c.dueOn })),
    tried: { tried: ck.filter((x) => x.outcome === "tried").length, hard: ck.filter((x) => x.outcome === "hard").length, notYet: ck.filter((x) => x.outcome === "not_yet").length },
    unclear: missed.slice(0, 6).map((m) => m.text),
    consent: [...kinds.entries()].map(([kind, granted]) => ({ kind, granted })),
    audioHeld: recs.filter((r) => !r.deletedAt).length,
  };
}
