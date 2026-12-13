import { and, desc, eq, gte, inArray, isNotNull, isNull } from "drizzle-orm";
import { requestStatus } from "@/lib/phase2/data-request";
import type { Db } from "@/lib/db";
import { coachMessages, coacheeReports, coachees, coacheeAccess, coacheeActivities, coacheeNotes, commitments, experimentCheckins, goalEvidence, goalRatings, goals, questionnaireResponses, sessions } from "@/lib/db/schema";

/**
 * The watch: plain rules over what the coachee did and did not do. No AI is needed to notice that someone went quiet,
 * that confidence is falling, or that a reflection is waiting. The AI review (advice.ts) starts from these signals.
 * Each signal says what happened, why it matters, and the one thing to do about it.
 */
const DAY = 86_400_000;

export type Signal = {
  code: string;
  coacheeId: string;
  label: string;
  tone: "warn" | "good" | "info";
  title: string;
  why: string;
  cta: string;
  href: string;
};

export async function signalsForCoach(db: Db, coachId: string, now = new Date()): Promise<Signal[]> {
  const cs = await db.select().from(coachees).where(and(eq(coachees.coachId, coachId), isNull(coachees.deletedAt)));
  const live = cs.filter((c) => c.status !== "example");
  if (!live.length) return [];
  const ids = live.map((c) => c.id);
  const [unread, sharedReports] = await Promise.all([
    db.select().from(coachMessages).where(and(inArray(coachMessages.coacheeId, ids), eq(coachMessages.sender, "coachee"), isNull(coachMessages.readAt))),
    db.select().from(coacheeReports).where(and(inArray(coacheeReports.coacheeId, ids), isNotNull(coacheeReports.sharedAt), gte(coacheeReports.sharedAt, new Date(now.getTime() - 14 * DAY)))),
  ]);
  const [ss, rs, cms, cks, notes, acts, qs, gs, acc, evs] = await Promise.all([
    db.select().from(sessions).where(inArray(sessions.coacheeId, ids)).orderBy(desc(sessions.createdAt)),
    db.select().from(goalRatings).where(inArray(goalRatings.coacheeId, ids)).orderBy(desc(goalRatings.createdAt)),
    db.select().from(commitments).where(inArray(commitments.coacheeId, ids)),
    db.select().from(experimentCheckins).where(and(inArray(experimentCheckins.coacheeId, ids), gte(experimentCheckins.createdAt, new Date(now.getTime() - 30 * DAY)))),
    db.select().from(coacheeNotes).where(inArray(coacheeNotes.coacheeId, ids)).orderBy(desc(coacheeNotes.createdAt)),
    db.select().from(coacheeActivities).where(inArray(coacheeActivities.coacheeId, ids)),
    db.select().from(questionnaireResponses).where(inArray(questionnaireResponses.coacheeId, ids)),
    db.select().from(goals).where(and(inArray(goals.coacheeId, ids), eq(goals.status, "active"))),
    db.select().from(coacheeAccess).where(and(inArray(coacheeAccess.coacheeId, ids), isNull(coacheeAccess.revokedAt))),
    db.select({ coacheeId: goalEvidence.coacheeId, kind: goalEvidence.kind, observedOn: goalEvidence.observedOn }).from(goalEvidence).where(inArray(goalEvidence.coacheeId, ids)),
  ]);
  const out: Signal[] = [];
  for (const c of live) {
    const base = { coacheeId: c.id, label: c.label };
    const href = `/coachees/${c.id}`;
    const mySessions = ss.filter((s) => s.coacheeId === c.id);
    const done = mySessions.filter((s) => ["analysed", "closed", "notes_only", "awaiting_approval"].includes(s.status));
    const lastDone = done[0]?.createdAt;
    const goal = gs.find((g) => g.coacheeId === c.id);
    const ratings = rs.filter((r) => r.coacheeId === c.id);
    const myCms = cms.filter((x) => x.coacheeId === c.id);
    const myNotes = notes.filter((n) => n.coacheeId === c.id);
    const myAcc = acc.filter((a) => a.coacheeId === c.id);

    // What the coachee did in their own app that needs an answer from the coach.
    const dr = requestStatus(c);
    if (dr) out.push({ ...base, code: "data-request", tone: "warn", title: dr === "in_progress" ? "Data deletion request (in progress)" : "Asked for their data to be deleted", why: "They used the request button in their app. They can see the status. Approving deletes everything and cannot be undone.", cta: "Review the request", href });
    const un = unread.filter((m) => m.coacheeId === c.id).length;
    if (un) out.push({ ...base, code: "unread", tone: "warn", title: `${un} unread message${un > 1 ? "s" : ""}`, why: "They wrote to you in the app. A quick reply keeps trust high between sessions.", cta: "Open the chat", href: `${href}?tab=connect&part=messages#messages` });
    const rep = sharedReports.filter((r) => r.coacheeId === c.id);
    if (rep.length) out.push({ ...base, code: "report-released", tone: "info", title: `${rep.length} assessment report${rep.length > 1 ? "s" : ""} released to you`, why: "They released their own report. Read it before the next session. The coaching tools now use it (names removed) when they advise.", cta: "Read the report", href: `${href}?tab=connect&part=start` });
    const topics = notes.filter((n) => n.coacheeId === c.id && n.kind === "topic" && (!lastDone || n.createdAt > lastDone));
    if (topics.length) out.push({ ...base, code: "topics", tone: "info", title: `${topics.length} topic${topics.length > 1 ? "s" : ""} for the next session`, why: "They added what they want to cover. Put it at the top of your session plan.", cta: "See the topics", href: `${href}?tab=connect&part=start` });

    if (!goal) out.push({ ...base, code: "no-goal", tone: "info", title: "No goal set yet", why: "Everything else in the app (progress, advice, resources) works off a goal.", cta: "Set a goal", href: `${href}?tab=plan` });
    if (!mySessions.length) out.push({ ...base, code: "no-session", tone: "info", title: "No session yet", why: "A first session turns the setup into a coaching relationship.", cta: "Plan the first session", href: `${href}?tab=sessions` });
    else if (lastDone && now.getTime() - lastDone.getTime() > 21 * DAY && !mySessions.some((s) => s.status === "planned"))
      out.push({ ...base, code: "gap", tone: "warn", title: `${Math.floor((now.getTime() - lastDone.getTime()) / DAY)} days since the last session`, why: "Momentum fades after about three weeks without a conversation.", cta: "Plan the next session", href: `${href}?tab=sessions` });

    // Confidence in the goal: look at the direction of the last three ratings.
    if (ratings.length >= 3) {
      const [a, , c3] = [ratings[0]!.rating, ratings[1]!.rating, ratings[2]!.rating];
      if (c3 - a >= 2) out.push({ ...base, code: "conf-down", tone: "warn", title: "Confidence in the goal is falling", why: `Their last three ratings went ${c3} then ${ratings[1]!.rating} then ${a}. A drop often means the goal, the experiments or something outside work needs a look.`, cta: "Message them or raise it in the next session", href: `${href}?tab=progress` });
      if (a - c3 >= 2) out.push({ ...base, code: "conf-up", tone: "good", title: "Confidence in the goal is rising", why: `Their last three ratings went ${c3} then ${ratings[1]!.rating} then ${a}. Worth naming and asking what changed.`, cta: "See progress", href: `${href}?tab=progress` });
    }

    // Experiments.
    const missed = myCms.filter((x) => x.status === "not_kept").length;
    const kept = myCms.filter((x) => x.status === "kept").length;
    const hard = cks.filter((k) => k.coacheeId === c.id && k.outcome === "hard").length;
    if (missed >= 2 || hard >= 2) out.push({ ...base, code: "stuck", tone: "warn", title: "Experiments are not landing", why: `${missed} not kept and ${hard} reported as hard recently. Usually the step is too big or the trigger is vague.`, cta: "Make the next experiment smaller", href: `${href}?tab=progress` });
    else if (kept >= 2) out.push({ ...base, code: "kept", tone: "good", title: `${kept} experiments kept`, why: "Follow-through is the strongest sign that change is happening. Raise the stretch.", cta: "See progress", href: `${href}?tab=progress` });

    // The perception loop: what the people around the coachee notice is the proof of change, so ask them every six weeks.
    if (goal && now.getTime() - goal.createdAt.getTime() > 42 * DAY) {
      const lastSay = Math.max(0, ...evs.filter((e) => e.coacheeId === c.id && e.kind === "stakeholder").map((e) => e.observedOn.getTime()));
      if (now.getTime() - lastSay > 42 * DAY)
        out.push({ ...base, code: "stakeholder-check", tone: "info", title: "Ask the people around them what has changed", why: "Nothing from their manager or team in six weeks. What others notice is the strongest proof of change, and it keeps the goal honest.", cta: "Add what others say", href: `${href}?tab=progress` });
    }

    // Gone quiet: they have a page but have done nothing in it for two weeks.
    const lastAct = Math.max(0, ...[...ratings.map((r) => r.createdAt.getTime()), ...myNotes.map((n) => n.createdAt.getTime()), ...cks.filter((k) => k.coacheeId === c.id).map((k) => k.createdAt.getTime()), ...acts.filter((a) => a.coacheeId === c.id && a.doneAt).map((a) => a.doneAt!.getTime())]);
    if (myAcc.length && now.getTime() - Math.max(lastAct, ...myAcc.map((a) => a.createdAt.getTime())) > 14 * DAY)
      out.push({ ...base, code: "quiet", tone: "warn", title: "Gone quiet in the app", why: "Nothing from them in two weeks. A short, personal message usually works better than a reminder.", cta: "Send a message", href: `${href}?tab=connect` });

    // Reflection waiting.
    const refl = myNotes.filter((n) => n.kind === "reflection" && n.sharedAt && now.getTime() - n.createdAt.getTime() < 14 * DAY);
    if (refl.length) out.push({ ...base, code: "reflection", tone: "info", title: `${refl.length} reflection${refl.length > 1 ? "s" : ""} shared with you`, why: "A reply within a day or two keeps the habit alive. The AI can draft it; you approve it.", cta: "Read and reply", href: `${href}?tab=connect` });

    // Questionnaire results to use.
    const fresh = qs.filter((q) => q.coacheeId === c.id && q.status !== "assigned" && now.getTime() - (q.assignedAt ?? now).getTime() < 21 * DAY);
    if (fresh.length) out.push({ ...base, code: "results", tone: "info", title: "New questionnaire results to use", why: "Results are only useful if they change the next conversation. See what they suggest.", cta: "See what it means", href: `${href}?tab=insights` });
  }
  const order = { warn: 0, info: 1, good: 2 } as const;
  return out.sort((a, b) => order[a.tone] - order[b.tone]);
}

/** A stable fingerprint of what the review would be based on. If it has not changed, no new AI review is paid for. */
export function signalHash(sigs: Signal[]): string {
  return sigs.map((s) => s.code).sort().join(",");
}
