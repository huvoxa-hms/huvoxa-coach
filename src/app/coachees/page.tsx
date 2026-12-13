import Link from "next/link";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import Avatar from "@/components/Avatar";
import { photoOf } from "@/lib/photo/service";
import { getCipher } from "@/lib/security/crypto";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachees, sessions, goals, assessmentResults, questionnaireResponses, commitments } from "@/lib/db/schema";
import { signalsForCoach } from "@/lib/watch/signals";
import { loadExampleAction, removeExampleAction } from "@/app/actions/coachee";

export const metadata = { title: "Coachees" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { actor, name } = await requireCoach();
  const db = getDb();
  const rows = await db.select().from(coachees).where(and(eq(coachees.coachId, actor.userId), isNull(coachees.deletedAt)));
  const ss = await db.select().from(sessions).where(eq(sessions.coachId, actor.userId)).orderBy(desc(sessions.createdAt));
  const gs = rows.length ? await db.select().from(goals).where(and(inArray(goals.coacheeId, rows.map((r) => r.id)), eq(goals.status, "active"))) : [];
  const ids = rows.map((r) => r.id);
  const ar = ids.length ? await db.select({ c: assessmentResults.coacheeId }).from(assessmentResults).where(inArray(assessmentResults.coacheeId, ids)) : [];
  const qr = ids.length ? await db.select({ c: questionnaireResponses.coacheeId }).from(questionnaireResponses).where(and(inArray(questionnaireResponses.coacheeId, ids), eq(questionnaireResponses.status, "completed"))) : [];
  const cm = ids.length ? await db.select({ c: commitments.coacheeId }).from(commitments).where(inArray(commitments.coacheeId, ids)) : [];
  const sig = await signalsForCoach(db, actor.userId);
  const example = rows.find((r) => r.status === "example");
  return (
    <Shell name={name}>
      <div className="cl-head">
        <div><span className="eyebrow">Your coachees</span><h1>Coachees</h1></div>
        <Link className="btn" href="/coachees/new">+ Add</Link>
      </div>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {rows.length === 0 ? (
        <div className="hero"><span className="eyebrow">Start here</span><h2>Add your first coachee</h2>
          <p className="lead" style={{ color: "rgba(238,250,248,.8)" }}>You add a label, they give consent, and the app walks you through the rest: goal, first session, questionnaires and progress.</p>
          <div className="row"><Link className="btn" href="/coachees/new">Add a coachee</Link>
            <form action={loadExampleAction}><button className="btn ghost">See a filled-in example first</button></form></div>
        </div>
      ) : (
        <div className="cl-grid">
          {rows.map((c) => {
            const mine = ss.filter((x) => x.coacheeId === c.id);
            const goal = gs.find((g) => g.coacheeId === c.id);
            const flags = sig.filter((x) => x.coacheeId === c.id && x.tone === "warn").length;
            const steps = [
              { k: "Goal", done: !!goal },
              { k: "Understand", done: ar.some((x) => x.c === c.id) || qr.some((x) => x.c === c.id) },
              { k: "Coach", done: mine.some((x) => ["analysed", "closed", "notes_only", "awaiting_approval"].includes(x.status)) },
              { k: "Experiment", done: cm.some((x) => x.c === c.id) },
              { k: "Track", done: false },
            ];
            const now = steps.findIndex((x) => !x.done);
            const upcoming = mine.filter((x) => x.scheduledAt && x.scheduledAt.getTime() > Date.now() && x.status === "planned").sort((p, q) => p.scheduledAt!.getTime() - q.scheduledAt!.getTime())[0];
            const held = mine.filter((x) => ["analysed", "closed", "notes_only", "awaiting_approval"].includes(x.status)).length;
            return (
              <div key={c.id} className="cl-wrap">
              <Link href={`/coachees/${c.id}`} className={`cl-card${flags ? " flag" : ""}`}>
                <div className="cl-top">
                  <Avatar photo={photoOf(getCipher(), c)} label={c.label} size={52} />
                  <div className="cl-name"><h3>{c.label}</h3>
                    {c.status === "example" ? <span className="pill">Example</span> : flags ? <span className="pill warn">{flags} to look at</span> : <span className="pill ok">On track</span>}</div>
                </div>
                <p className="cl-goal">{goal ? goal.text : "No goal yet. Open to set one."}</p>
                <div className="cl-dots" aria-hidden="true">{steps.map((st, i) => <span key={st.k} className={st.done ? "d" : i === now ? "n" : ""} />)}</div>
                <div className="cl-foot">
                  <span>{held} session{held === 1 ? "" : "s"}</span>
                  <span>{upcoming ? `Next ${upcoming.scheduledAt!.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}` : now >= 0 ? `Next: ${steps[now]!.k}` : "All under way"}</span>
                </div>
              </Link>
              <Link href={`/coachees/${c.id}?tab=setup`} className="cl-set" aria-label={`Settings for ${c.label}`}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 00-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 00-2-1.2L14.2 3h-4l-.4 2.6a7 7 0 00-2 1.2l-2.3-.9-2 3.4 2 1.5A7 7 0 005 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-.9a7 7 0 002 1.2l.4 2.6h4l.4-2.6a7 7 0 002-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z" /></svg>Settings</Link>
              </div>
            );
          })}
          <Link href="/coachees/new" className="cl-card cl-add"><i>+</i><b>Add a coachee</b></Link>
        </div>
      )}
      {example ? <form action={removeExampleAction.bind(null, example.id)} style={{ marginTop: 16 }}><button className="btn ghost">Remove the example coachee</button></form>
        : rows.length > 0 ? <form action={loadExampleAction} style={{ marginTop: 16 }}><button className="btn ghost">Load the example coachee</button></form> : null}
    </Shell>
  );
}
