import Link from "next/link";
import { and, asc, eq, gte, isNull } from "drizzle-orm";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachees, sessions, coachInsights, resourceAudience, resources } from "@/lib/db/schema";
import { signalsForCoach } from "@/lib/watch/signals";
import { loadExampleAction } from "@/app/actions/coachee";

export const metadata = { title: "Today" };
export const dynamic = "force-dynamic";

const greet = () => { const h = (new Date().getUTCHours() + 4) % 24; return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; };

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { actor, name } = await requireCoach();
  const db = getDb();
  const rows = await db.select().from(coachees).where(and(eq(coachees.coachId, actor.userId), isNull(coachees.deletedAt)));
  const label = new Map(rows.map((r) => [r.id, r.label]));
  const sig = await signalsForCoach(db, actor.userId);
  const upcoming = (await db.select().from(sessions).where(and(eq(sessions.coachId, actor.userId), eq(sessions.status, "planned"), gte(sessions.scheduledAt, new Date()))).orderBy(asc(sessions.scheduledAt)).limit(5));
  const ai = await db.select().from(coachInsights).where(and(eq(coachInsights.coachId, actor.userId), isNull(coachInsights.dismissedAt)));
  const suggested = await db.select({ id: resourceAudience.id }).from(resourceAudience).innerJoin(resources, eq(resources.id, resourceAudience.resourceId)).where(and(eq(resources.coachId, actor.userId), eq(resourceAudience.state, "suggested")));
  const todo = sig.filter((s) => s.tone !== "good");
  const wins = sig.filter((s) => s.tone === "good");
  const first = name?.split(" ")[0] ?? "";

  return (
    <Shell name={name}>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      <div className="hero">
        <span className="eyebrow">Today</span>
        <h1>{greet()}{first ? `, ${first}` : ""}.</h1>
        <p className="lead" style={{ maxWidth: "56ch" }}>
          {rows.length === 0 ? "Add your first coachee and the app will walk you through what to do next."
            : todo.length ? `${todo.length} thing${todo.length > 1 ? "s" : ""} worth your attention today. Everything below says why it matters and what to do.`
            : "Nothing needs you right now. Your coachees are moving and the app is watching in the background."}
        </p>
        <div className="row">
          <Link className="btn" href="/coachees/new">Add a coachee</Link>
          <Link className="btn ghost" href="/insights">See all insights</Link>
          {suggested.length ? <Link className="btn ghost" href="/resources?tab=suggested">{suggested.length} resource{suggested.length > 1 ? "s" : ""} found for your coachees</Link> : null}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="panel"><h2>How this works</h2>
          <div className="explain">
            <div><h3>1 · Add</h3><p>Give a coachee a label. Their name stays in your vault.</p></div>
            <div><h3>2 · Understand</h3><p>A needs analysis and goal show where coaching can help.</p></div>
            <div><h3>3 · Coach</h3><p>Prepare, record, debrief. The app finds patterns you would miss.</p></div>
            <div><h3>4 · Follow through</h3><p>Experiments, reflections and resources keep change moving between sessions.</p></div>
          </div>
          <form action={loadExampleAction}><button className="btn ghost">Load a filled-in example to explore</button></form>
        </div>
      ) : null}

      {todo.length ? (
        <div className="panel"><h2>What needs you</h2>
          <p className="note">Found by the app from what your coachees did, and did not do. Newest concerns first.</p>
          {todo.slice(0, 8).map((s) => (
            <div key={s.coacheeId + s.code} className={`insight ${s.tone}`}>
              <div className="ico">{s.tone === "warn" ? "!" : "i"}</div>
              <div style={{ flex: 1 }}><b>{s.label}: {s.title}</b><div className="why">{s.why}</div></div>
              <Link className="btn ghost" href={s.href}>{s.cta}</Link>
            </div>
          ))}
          {todo.length > 8 ? <p className="note"><Link href="/insights">See all {todo.length}</Link></p> : null}
        </div>
      ) : null}

      <div className="grid">
        {upcoming.length ? (
          <div className="panel"><h2>Coming up</h2>
            {upcoming.map((s) => <p key={s.id} style={{ margin: "10px 0" }}><b>{label.get(s.coacheeId) ?? "Coachee"}</b>, session {s.number}<br /><span className="note">{s.scheduledAt?.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" })} · <Link href={`/sessions/${s.id}`}>Prepare</Link></span></p>)}
          </div>
        ) : null}
        {wins.length ? (
          <div className="panel"><h2>Worth celebrating</h2>
            {wins.slice(0, 4).map((s) => <div key={s.coacheeId + s.code} className="insight good"><div className="ico">✓</div><div><b>{s.label}: {s.title}</b><div className="why">{s.why}</div></div></div>)}
          </div>
        ) : null}
        {ai.length ? (
          <div className="panel"><h2>Your AI coach assistant</h2>
            {ai.slice(0, 3).map((i) => <div key={i.id} className="insight"><div className="ico">✦</div><div><b>{label.get(i.coacheeId) ?? "Coachee"}</b>{i.content.headline}<div className="why"><Link href={`/coachees/${i.coacheeId}`}>Open</Link></div></div></div>)}
          </div>
        ) : null}
      </div>

      {rows.length ? (
        <>
          <h2 style={{ margin: "26px 0 10px" }}>Your coachees</h2>
          <div className="grid">
            {rows.map((c) => {
              const mine = sig.filter((x) => x.coacheeId === c.id);
              const w = mine.filter((x) => x.tone === "warn").length;
              return <Link key={c.id} href={`/coachees/${c.id}`} className="card" style={{ textDecoration: "none", color: "inherit" }}>
                <div className="row" style={{ justifyContent: "space-between" }}><h3>{c.label}</h3>{c.status === "example" ? <span className="pill">Example</span> : w ? <span className="pill warn">{w} to look at</span> : <span className="pill ok">On track</span>}</div>
                <p className="note" style={{ margin: "6px 0 0" }}>{mine[0]?.title ?? "Open"}</p></Link>;
            })}
          </div>
        </>
      ) : null}
    </Shell>
  );
}
