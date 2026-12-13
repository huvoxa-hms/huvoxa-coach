import Link from "next/link";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachees, coachInsights, coachProfiles, commitments, goalRatings, sessions } from "@/lib/db/schema";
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
  // Across all coachees: totals a coach can say out loud about their practice.
  const ids = rows.map((c) => c.id);
  const [allS, allC, allR] = ids.length ? await Promise.all([
    db.select({ coacheeId: sessions.coacheeId, status: sessions.status }).from(sessions).where(inArray(sessions.coacheeId, ids)),
    db.select({ status: commitments.status }).from(commitments).where(inArray(commitments.coacheeId, ids)),
    db.select({ coacheeId: goalRatings.coacheeId, rating: goalRatings.rating }).from(goalRatings).where(inArray(goalRatings.coacheeId, ids)).orderBy(asc(goalRatings.createdAt)),
  ]) : [[], [], []];
  const held = allS.filter((x) => ["analysed", "closed", "notes_only", "awaiting_approval"].includes(x.status)).length;
  const decided = allC.filter((x) => x.status === "kept" || x.status === "not_kept");
  const keptPct = decided.length ? Math.round((decided.filter((x) => x.status === "kept").length / decided.length) * 100) : null;
  const moves = ids.map((id) => allR.filter((r) => r.coacheeId === id)).filter((r) => r.length >= 2).map((r) => r.at(-1)!.rating - r[0]!.rating);
  const avgMove = moves.length ? moves.reduce((a, b) => a + b, 0) / moves.length : null;
  return (
    <Shell name={name}>
      <div className="pagehead"><span className="eyebrow">Insights</span><h1>What the data says, and what to do</h1>
        <p className="lead">What changed for each coachee since you last looked, and the next step for you.</p></div>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {done === "review" ? <div className="alert" role="status" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>Review ready below.</div> : null}

      {rows.length === 0 ? <div className="panel"><p style={{ margin: 0 }}>Insights appear once you have a coachee and they start to use the app. <Link href="/coachees/new">Add a coachee</Link>.</p></div> : null}

      {rows.length >= 2 ? (
        <div className="panel"><span className="eyebrow">Across your coachees</span>
          <div className="ca-stats" style={{ marginTop: 8 }}>
            <div className="ca-stat"><span>{rows.length}</span><small>coachees</small></div>
            <div className="ca-stat"><span>{held}</span><small>sessions held</small></div>
            <div className="ca-stat"><span>{keptPct === null ? "–" : `${keptPct}%`}</span><small>experiments kept</small></div>
            <div className="ca-stat"><span>{avgMove === null ? "–" : `${avgMove > 0 ? "+" : ""}${avgMove.toFixed(1)}`}</span><small>average confidence change</small></div>
          </div></div>
      ) : null}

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
      <div className="panel">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div><h2>Weekly AI review</h2><p className="note" style={{ margin: 0 }}>Every Monday the AI reviews each coachee whose activity has changed, and searches for resources. Uses credits only when something changed. Only goals with names removed and labels are sent.</p></div>
          <form action={setWeeklyReviewAction.bind(null, !weekly)}><input type="hidden" name="back" value="/insights" /><button className={weekly ? "btn ghost" : "btn"}>{weekly ? "Turn off" : "Turn on"}</button></form>
        </div>
      </div>
    </Shell>
  );
}
