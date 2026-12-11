import { and, desc, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { sessions, sessionFeedback, sessionFeedbackReceipts } from "@/lib/db/schema";
import { openAccess } from "@/lib/phase2/coachee-app";
import { audit } from "@/lib/security/audit";

/** Ratings and feedback stay hidden until this many are waiting. */
export const MIN_RESPONSES = 3;

export const DIMENSIONS = [
  { key: "overall", label: "The session overall" },
  { key: "listening", label: "I felt listened to" },
  { key: "challenge", label: "I was challenged to grow" },
  { key: "usefulness", label: "I can use what we covered" },
] as const;
export const HELPED = ["Felt listened to", "Made me think differently", "Clear next steps", "Challenged me", "Safe to be honest", "Good use of our time"] as const;
export const TRY_MORE = ["More challenge", "More time to think", "A clearer structure", "More practical tools", "More follow-up between sessions", "More focus on my goal"] as const;

/** The coachee's most recent session that actually took place. */
export async function lastSessionFor(db: Db, token: string) {
  const o = await openAccess(db, token);
  if (!o) return null;
  const [s] = await db.select().from(sessions)
    .where(and(eq(sessions.coacheeId, o.coachee.id), notInArray(sessions.status, ["planned", "briefed", "consented"])))
    .orderBy(desc(sessions.number)).limit(1);
  if (!s) return null;
  const [r] = await db.select({ id: sessionFeedbackReceipts.id }).from(sessionFeedbackReceipts).where(and(eq(sessionFeedbackReceipts.coacheeId, o.coachee.id), eq(sessionFeedbackReceipts.sessionId, s.id))).limit(1);
  return { id: s.id, number: s.number, rated: !!r };
}

export type FeedbackInput = { ratings: Record<string, number>; helped: string[]; tryMore: string[] };

export async function submitFeedback(db: Db, token: string, input: FeedbackInput) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  const last = await lastSessionFor(db, token);
  if (!last) throw new Error("There is no session to rate yet");
  if (last.rated) throw new Error("You have already rated this session. Thank you.");
  const ratings: Record<string, number> = {};
  for (const d of DIMENSIONS) {
    const v = Math.round(Number(input.ratings[d.key]));
    if (!(v >= 1 && v <= 5)) throw new Error("Please give each line a rating from 1 to 5");
    ratings[d.key] = v;
  }
  const helped = input.helped.filter((x) => (HELPED as readonly string[]).includes(x));
  const tryMore = input.tryMore.filter((x) => (TRY_MORE as readonly string[]).includes(x));
  const month = new Date().toISOString().slice(0, 7);
  const coachId = o.coachee.coachId;
  await db.transaction(async (tx) => {
    // The receipt and the feedback share no key. Nothing joins them.
    await tx.insert(sessionFeedbackReceipts).values({ coacheeId: o.coachee.id, sessionId: last.id });
    await tx.insert(sessionFeedback).values({ coachId, month, ratings, helped, tryMore });
    const waiting = await tx.select({ id: sessionFeedback.id }).from(sessionFeedback).where(and(eq(sessionFeedback.coachId, coachId), isNull(sessionFeedback.releasedAt)));
    if (waiting.length >= MIN_RESPONSES) {
      const batch = crypto.randomUUID();
      await tx.update(sessionFeedback).set({ batchId: batch, releasedAt: new Date() }).where(inArray(sessionFeedback.id, waiting.map((w) => w.id)));
    }
  });
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: "session_feedback.submitted", entity: "coachee", entityId: o.coachee.id, coacheeId: null });
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
const word = (n: number, total: number) => (n === total ? "everyone" : n / total >= 0.67 ? "most of you" : n / total >= 0.4 ? "about half" : "some");

/** Turns one released batch into developmental feedback in the coach's own voice of growth, with no individual answers. */
export function developmentalText(rows: { ratings: Record<string, number>; helped: string[]; tryMore: string[] }[]) {
  const n = rows.length;
  const dims = DIMENSIONS.map((d) => ({ ...d, avg: avg(rows.map((r) => r.ratings[d.key] ?? 0)) }));
  const count = (list: readonly string[], pick: (r: (typeof rows)[number]) => string[]) => list.map((x) => ({ x, n: rows.filter((r) => pick(r).includes(x)).length })).filter((c) => c.n > 0).sort((a, b) => b.n - a.n);
  const strengths = count(HELPED, (r) => r.helped);
  const growth = count(TRY_MORE, (r) => r.tryMore);
  const best = [...dims].sort((a, b) => b.avg - a.avg)[0]!;
  const low = [...dims].sort((a, b) => a.avg - b.avg)[0]!;
  const lines: string[] = [];
  lines.push(`Across ${n} coachees, your sessions were rated ${avg(dims.map((d) => d.avg)).toFixed(1)} out of 5 on average. Your strongest area was "${best.label.toLowerCase()}" (${best.avg.toFixed(1)}).`);
  if (strengths.length) lines.push(`What is working: ${strengths.slice(0, 3).map((s) => `${word(s.n, n)} said "${s.x.toLowerCase()}"`).join("; ")}. Keep doing this on purpose.`);
  if (low.avg < best.avg - 0.2) lines.push(`Your biggest room to grow is "${low.label.toLowerCase()}" (${low.avg.toFixed(1)}). Try one small change in your next three sessions and see whether it moves.`);
  if (growth.length) lines.push(`What coachees would value more of: ${growth.slice(0, 3).map((g) => `${g.x.toLowerCase()} (${word(g.n, n)})`).join(", ")}.`);
  return { n, dims, lines };
}

/** Coach side: released batches, and how many are still waiting. Never returns an unreleased row. */
export async function feedbackForCoach(db: Db, coachId: string) {
  const [w] = await db.select({ c: sql<number>`count(*)::int` }).from(sessionFeedback).where(and(eq(sessionFeedback.coachId, coachId), isNull(sessionFeedback.releasedAt)));
  const released = await db.select().from(sessionFeedback).where(and(eq(sessionFeedback.coachId, coachId), sql`${sessionFeedback.releasedAt} is not null`)).orderBy(desc(sessionFeedback.releasedAt));
  const byBatch = new Map<string, typeof released>();
  for (const r of released) byBatch.set(r.batchId!, [...(byBatch.get(r.batchId!) ?? []), r]);
  const batches = [...byBatch.values()].map((rows) => ({
    month: rows[0]!.month,
    ...developmentalText(rows.map((r) => ({ ratings: r.ratings as Record<string, number>, helped: r.helped as string[], tryMore: r.tryMore as string[] }))),
  }));
  return { waiting: w?.c ?? 0, batches };
}
