import { and, eq, inArray } from "drizzle-orm";
import type { getDb } from "@/lib/db";
import { assessmentResults, commitments, goals, questionnaireResponses, sessions } from "@/lib/db/schema";

type Db = ReturnType<typeof getDb>;

/** What we know about one coachee, in plain counts. */
export type PathState = {
  sent: number;          // questionnaires sent (any state)
  answered: number;      // questionnaires completed + assessment reports added
  booked: number;        // sessions booked and still ahead
  held: number;          // sessions that have started
  hasGoal: boolean;
  experiments: number;   // all experiments agreed
  openExperiments: number;
  upcoming?: { id: string; number: number; briefed: boolean } | null; // the next session ahead, if one is booked
};

export type PathStep = { key: string; title: string; why: string; done: boolean };
export type PathNext = { stepKey: string; title: string; why: string; label: string; tab: string; view?: string; href?: string };

/** The coaching path, in the order a coach does it. Each step is done when the data says so. */
export function pathSteps(s: PathState): PathStep[] {
  return [
    { key: "send", title: "Send a questionnaire", why: "Five minutes for them, and it shows you where to start.", done: s.sent > 0 || s.answered > 0 },
    { key: "answers", title: "Their answers come in", why: "You see their results as plain words and charts.", done: s.answered > 0 },
    { key: "book", title: "Book the first session", why: "Put it in the calendar so it is real.", done: s.booked > 0 || s.held > 0 },
    { key: "session", title: "Run the first session", why: "Prepare, get consent, coach, then read the debrief.", done: s.held > 0 },
    { key: "goal", title: "Agree the goal", why: "One sentence, and how you will both know it is working.", done: s.hasGoal },
    { key: "experiment", title: "Agree one experiment", why: "A small thing to try before the next session.", done: s.experiments > 0 },
    { key: "review", title: "Review and repeat", why: "Next session starts from what they tried. Retest after a few sessions to show change.", done: s.held > 1 && s.openExperiments === 0 && s.experiments > 0 },
  ];
}

/** The one thing to do now, with the button that does it. */
export function nextStep(s: PathState): PathNext {
  const steps = pathSteps(s);
  const cur = steps.find((x) => !x.done) ?? steps[steps.length - 1]!;
  const by: Record<string, Omit<PathNext, "stepKey" | "title" | "why">> = {
    send: { label: "Choose a questionnaire", tab: "insights", view: "q" },
    answers: { label: "See what has been sent", tab: "insights", view: "q" },
    book: { label: "Book a session", tab: "sessions" },
    session: { label: s.booked ? "Open the session" : "Book a session", tab: "sessions" },
    goal: { label: "Set the goal", tab: "plan" },
    experiment: { label: "Agree an experiment", tab: "plan" },
    review: { label: s.openExperiments ? "See how it is going" : "See progress", tab: "progress" },
  };
  // A booked session ahead beats a generic "see progress": go straight to its preparation.
  if (cur.key === "review" && s.upcoming) return { stepKey: "prepare", title: `Prepare for Session ${s.upcoming.number}`, why: s.upcoming.briefed ? "The briefing is ready. Read it and pick your question." : "It is booked. Open it to see the briefing.", label: s.upcoming.briefed ? "Open the briefing" : "Prepare the session", tab: "sessions", href: `/sessions/${s.upcoming.id}` };
  // Waiting is not a dead end: while answers are pending, the useful move is booking the session.
  if (cur.key === "answers" && s.booked === 0 && s.held === 0) return { stepKey: "book", title: "Book the first session", why: "Their answers are on the way. Book the session while you wait.", ...by.book! };
  return { stepKey: cur.key, title: cur.title, why: cur.why, ...by[cur.key]! };
}

/** Counts for a set of coachees, one query per table. */
export async function pathStates(db: Db, ids: string[]): Promise<Map<string, PathState>> {
  const out = new Map<string, PathState>(ids.map((id) => [id, { sent: 0, answered: 0, booked: 0, held: 0, hasGoal: false, experiments: 0, openExperiments: 0 }]));
  if (!ids.length) return out;
  const q = await db.select({ id: questionnaireResponses.coacheeId, status: questionnaireResponses.status }).from(questionnaireResponses).where(inArray(questionnaireResponses.coacheeId, ids));
  for (const r of q) { const s = out.get(r.id)!; s.sent++; if (r.status === "completed") s.answered++; }
  const a = await db.select({ id: assessmentResults.coacheeId }).from(assessmentResults).where(inArray(assessmentResults.coacheeId, ids));
  for (const r of a) out.get(r.id)!.answered++;
  const ss = await db.select({ id: sessions.coacheeId, status: sessions.status, at: sessions.scheduledAt, number: sessions.number, sid: sessions.id }).from(sessions).where(inArray(sessions.coacheeId, ids));
  const HELD = ["analysed", "closed", "notes_only", "awaiting_approval"];
  for (const r of ss) {
    const st = out.get(r.id)!;
    if (HELD.includes(r.status)) st.held++;
    else if (["planned", "briefed"].includes(r.status) && (!r.at || r.at.getTime() > Date.now() - 3_600_000)) {
      st.booked++;
      if (!st.upcoming || r.number < st.upcoming.number) st.upcoming = { id: r.sid, number: r.number, briefed: r.status === "briefed" };
    } else if (!["planned", "briefed"].includes(r.status)) st.held++; // consented, recording, processing: under way, counts as started
  }
  const g = await db.select({ id: goals.coacheeId }).from(goals).where(and(inArray(goals.coacheeId, ids), eq(goals.status, "active")));
  for (const r of g) out.get(r.id)!.hasGoal = true;
  const c = await db.select({ id: commitments.coacheeId, status: commitments.status }).from(commitments).where(inArray(commitments.coacheeId, ids));
  for (const r of c) { const s = out.get(r.id)!; s.experiments++; if (r.status === "open") s.openExperiments++; }
  return out;
}
