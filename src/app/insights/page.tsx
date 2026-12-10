import Link from "next/link";
import { and, eq, isNull } from "drizzle-orm";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachees, coachInsights, coachProfiles } from "@/lib/db/schema";
import { signalsForCoach } from "@/lib/watch/signals";
import { dismissInsightAction, reviewCoacheeAction, setWeeklyReviewAction } from "@/app/actions/watch";

export const metadata = { title: "Insights" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; done?: string }> }) {
  const { error, done } = await searchParams;
  const { actor, name } = await requireCoach();
  const db = getDb();
  const rows = (await db.select().from(coachees).where(and(eq(coachees.coachId, actor.userId), isNull(coachees.deletedAt)))).filter((c) => c.status !== "example");
  const sig = await signalsForCoach(db, actor.userId);
  const ai = await db.select().from(coachInsights).where(and(eq(coachInsights.coachId, actor.userId), isNull(coachInsights.dismissedAt)));
  const [prof] = await db.select().from(coachProfiles).where(eq(coachProfiles.userId, actor.userId)).limit(1);
  const weekly = !!prof?.weeklyAiReview;
  return (
    <Shell name={name}>
      <div className="pagehead"><span className="eyebrow">Insights</span><h1>What the data says, and what to do</h1>
        <p className="lead">The app watches what each coachee does between sessions and tells you what changed. Detection is by rule and costs nothing. The AI review turns the pattern into advice and next steps for you, the coach.</p></div>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {done === "review" ? <div className="alert" role="status" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>Review ready below.</div> : null}

      <div className="panel">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div><h2>Weekly AI review</h2><p className="note" style={{ margin: 0 }}>Every Monday the AI reviews each coachee whose activity has changed, and searches for resources. Uses credits only when something changed. Only goals with names removed and labels are sent.</p></div>
          <form action={setWeeklyReviewAction.bind(null, !weekly)}><input type="hidden" name="back" value="/insights" /><button className={weekly ? "btn ghost" : "btn"}>{weekly ? "Turn off" : "Turn on"}</button></form>
        </div>
      </div>

      {rows.length === 0 ? <div className="panel"><p style={{ margin: 0 }}>Insights appear once you have a coachee and they start to use the app. <Link href="/coachees/new">Add a coachee</Link>.</p></div> : null}

      {rows.map((c) => {
        const mine = sig.filter((s) => s.coacheeId === c.id);
        const insight = ai.find((i) => i.coacheeId === c.id);
        return (
          <div className="panel" key={c.id}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <h2><Link href={`/coachees/${c.id}`} style={{ color: "inherit", textDecoration: "none" }}>{c.label}</Link></h2>
              <form action={reviewCoacheeAction.bind(null, c.id)}><input type="hidden" name="back" value="/insights" /><button className="btn ghost">{insight ? "Refresh AI review" : "Get an AI review"}</button></form>
            </div>
            {insight ? (
              <div className="insight"><div className="ico">✦</div><div style={{ flex: 1 }}>
                <b>{insight.content.headline}</b>
                <div className="why"><strong>Explore next:</strong> {insight.content.focus}</div>
                <ul className="clean" style={{ marginTop: 8 }}>{insight.content.steps.map((s, i) => <li key={i}>{s}</li>)}</ul>
                {insight.content.themes.length ? <p className="note" style={{ margin: "8px 0 0" }}>Themes: {insight.content.themes.join(" · ")} · <Link href="/resources?tab=suggested">find resources</Link></p> : null}
              </div>
                <form action={dismissInsightAction.bind(null, insight.id)}><input type="hidden" name="back" value="/insights" /><button className="btn ghost" aria-label="Dismiss">×</button></form></div>
            ) : null}
            {mine.length === 0 ? <p className="note">Nothing to report yet. Detected: no changes.</p> : mine.map((s) => (
              <div key={s.code} className={`insight ${s.tone}`}><div className="ico">{s.tone === "warn" ? "!" : s.tone === "good" ? "✓" : "i"}</div>
                <div style={{ flex: 1 }}><b>{s.title}</b><div className="why">{s.why}</div></div><Link className="btn ghost" href={s.href}>{s.cta}</Link></div>
            ))}
          </div>
        );
      })}
    </Shell>
  );
}
