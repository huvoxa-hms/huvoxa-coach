import Link from "next/link";
import { and, desc, eq, gt, ne } from "drizzle-orm";
import Avatar from "@/components/Avatar";
import { photoOf } from "@/lib/photo/service";
import { getCipher } from "@/lib/security/crypto";
import { getDb } from "@/lib/db";
import { assessmentResults, coachees, commitments, goals, questionnaireResponses, sessions } from "@/lib/db/schema";
import { coachSignals } from "@/lib/signals/service";
import { AskList } from "@/components/SignalList";
import { listGoalRatings } from "@/lib/progress/service";

type Db = ReturnType<typeof getDb>;

/**
 * "Next session" briefing, shown at the top of Today. One page that answers: who am I seeing, what did we agree,
 * what has changed since, and what could I ask. Everything comes from data the coach already has.
 */
export default async function NextBriefing({ db, coachId }: { db: Db; coachId: string }) {
  const [next] = await db.select().from(sessions).where(and(eq(sessions.coachId, coachId), eq(sessions.status, "planned"), gt(sessions.scheduledAt, new Date(Date.now() - 3_600_000)))).orderBy(sessions.scheduledAt).limit(1);
  if (!next) return null;
  const [c] = await db.select().from(coachees).where(eq(coachees.id, next.coacheeId)).limit(1);
  if (!c) return null;
  const [goal] = await db.select().from(goals).where(and(eq(goals.coacheeId, c.id), eq(goals.status, "active"))).orderBy(desc(goals.createdAt)).limit(1);
  const ratings = await listGoalRatings(db, c.id);
  const cms = await db.select().from(commitments).where(eq(commitments.coacheeId, c.id)).orderBy(desc(commitments.createdAt));
  const [last] = await db.select().from(sessions).where(and(eq(sessions.coacheeId, c.id), ne(sessions.status, "planned"))).orderBy(desc(sessions.number)).limit(1);
  const lastAt = last?.endedAt ?? last?.startedAt ?? last?.createdAt ?? null;
  const qs = await db.select({ at: questionnaireResponses.completedAt }).from(questionnaireResponses).where(and(eq(questionnaireResponses.coacheeId, c.id), eq(questionnaireResponses.status, "completed")));
  const res = await db.select({ at: assessmentResults.importedAt }).from(assessmentResults).where(eq(assessmentResults.coacheeId, c.id));
  const fresh = [...qs.map((x) => x.at), ...res.map((x) => x.at)].filter((d): d is Date => !!d && (!lastAt || d > lastAt)).length;
  const open = cms.filter((x) => x.status === "open"), kept = cms.filter((x) => x.status === "kept").length, missed = cms.filter((x) => x.status === "not_kept").length;
  const latest = ratings.at(-1)?.rating, first = ratings[0]?.rating;
  const delta = latest !== undefined && first !== undefined && ratings.length > 1 ? latest - first : null;
  // Questions are chosen by rule from what is in the data, so each one has a reason.
  const asks: string[] = [];
  if (!goal) asks.push("If this worked out, what would be different in three months?");
  if (open[0]) asks.push(`What happened when you tried: "${open[0].action}"? What did you notice?`);
  if (missed) asks.push("What got in the way last time, and what would make it easier?");
  if (delta !== null && delta < 0) asks.push("Your confidence has dropped. What would move it up one point?");
  if (fresh) asks.push("You have new results in. What do you expect they say about you?");
  if (asks.length < 3) asks.push("What do you most want to leave this session with?");
  if (asks.length < 3) asks.push("What is the one thing that would make the biggest difference this week?");
  const sig = await coachSignals(db, getCipher(), coachId, c.id);
  const when = next.scheduledAt!.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: next.timezone || "Asia/Dubai" });
  return (
    <section className="nb panel">
      <div className="nb-top">
        <Avatar photo={photoOf(getCipher(), c)} label={c.label} size={48} />
        <div className="nb-who"><span className="eyebrow">Next session · {when}</span><h2>{c.label}, session {next.number}</h2></div>
        <Link className="btn" href={`/sessions/${next.id}`}>Open session</Link>
      </div>
      <div className="nb-grid">
        <div className="nb-c"><span>Goal</span><p>{goal ? goal.text : "No goal agreed yet."}</p></div>
        <div className="nb-c"><span>Confidence</span><p><b>{latest !== undefined ? `${latest}/10` : "No rating"}</b>{delta !== null ? <small className={delta >= 0 ? "up" : "down"}> {delta > 0 ? "+" : ""}{delta} since the start</small> : null}</p></div>
        <div className="nb-c"><span>Experiments</span><p><b>{open.length}</b> open · {kept} kept{missed ? ` · ${missed} not kept` : ""}</p></div>
        <div className="nb-c"><span>New since last session</span><p>{fresh ? <b>{fresh} result{fresh === 1 ? "" : "s"} in</b> : "Nothing new"}{last ? <small> · last met {lastAt?.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</small> : null}</p></div>
      </div>
      {open.length ? <div className="nb-list"><span>Agreed last time</span>{open.slice(0, 3).map((x) => <p key={x.id}>If {x.trigger}, I will {x.action}.</p>)}</div> : null}
      <div className="nb-list"><span>Could ask</span>{sig.asks.length ? <AskList coacheeId={c.id} asks={sig.asks} backTo="/dashboard" limit={3} /> : asks.slice(0, 3).map((q) => <p key={q}>{q}</p>)}</div>
      <div className="row"><Link className="btn ghost" href={`/coachees/${c.id}`}>Open coachee</Link><Link className="btn ghost" href={`/coachees/${c.id}?tab=insights`}>Results</Link></div>
    </section>
  );
}
