import Link from "next/link";
import { and, asc, eq, gte, inArray, isNull } from "drizzle-orm";
import Avatar from "@/components/Avatar";
import { photoOf } from "@/lib/photo/service";
import { getCipher } from "@/lib/security/crypto";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { Bars, Ring, Segments } from "@/components/charts";
import { journeyFor } from "@/lib/plan/service";
import { coachees, commitments, sessions, coachInsights, resourceAudience, resources } from "@/lib/db/schema";
import { signalsForCoach } from "@/lib/watch/signals";
import { feedbackForCoach } from "@/lib/feedback/service";
import { nextStep, pathStates } from "@/lib/path/next";
import NextBriefing from "@/components/NextBriefing";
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
  const upcoming = (await db.select().from(sessions).where(and(eq(sessions.coachId, actor.userId), inArray(sessions.status, ["planned", "briefed"]), gte(sessions.scheduledAt, new Date()))).orderBy(asc(sessions.scheduledAt)).limit(5));
  const ai = await db.select().from(coachInsights).where(and(eq(coachInsights.coachId, actor.userId), isNull(coachInsights.dismissedAt)));
  const suggested = await db.select({ id: resourceAudience.id }).from(resourceAudience).innerJoin(resources, eq(resources.id, resourceAudience.resourceId)).where(and(eq(resources.coachId, actor.userId), eq(resourceAudience.state, "suggested")));
  const fb = await feedbackForCoach(db, getCipher(), actor.userId).catch(() => null);
  const unwritten = fb ? fb.batches.filter((b) => !b.writeup).length : 0;
  const todo = sig.filter((s) => s.tone !== "good");
  const wins = sig.filter((s) => s.tone === "good");
  const first = name?.split(" ")[0] ?? "";
  // Charts: sessions per week (last 8), where coachees are in the journey, and how many experiments were kept.
  const since = new Date(Date.now() - 56 * 86_400_000);
  const recent = await db.select({ at: sessions.createdAt, status: sessions.status }).from(sessions).where(and(eq(sessions.coachId, actor.userId), gte(sessions.createdAt, since)));
  const weeks = Array.from({ length: 8 }, (_, i) => { const end = Date.now() - (7 - i) * 7 * 86_400_000; return { label: new Date(end).toLocaleDateString("en-GB", { day: "numeric", month: "short" }), value: recent.filter((r) => +r.at > end - 7 * 86_400_000 && +r.at <= end).length }; });
  const stages = { start: 0, understand: 0, coaching: 0 };
  for (const r of rows) { const j = await journeyFor(db, r.id); if (j.held > 0) stages.coaching++; else if (j.needs || j.drivers) stages.understand++; else stages.start++; }
  const cm = rows.length ? await db.select({ status: commitments.status }).from(commitments).innerJoin(coachees, eq(coachees.id, commitments.coacheeId)).where(eq(coachees.coachId, actor.userId)) : [];
  const kept = cm.filter((x) => x.status === "kept").length, closedCm = cm.filter((x) => x.status !== "open").length;

  return (
    <Shell name={name}>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      <div className="hero">
        <span className="eyebrow">Today</span>
        <h1>{greet()}{first ? `, ${first}` : ""}.</h1>
        <p className="lead" style={{ maxWidth: "56ch" }}>
          {rows.length === 0 ? "Add your first coachee and the app will walk you through what to do next."
            : todo.length ? `${todo.length} thing${todo.length > 1 ? "s" : ""} worth your attention today. Everything below says why it matters and what to do.`
            : upcoming[0]?.scheduledAt ? `Your next session is ${upcoming[0].scheduledAt.toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: upcoming[0].timezone || "Asia/Dubai" })} with ${label.get(upcoming[0].coacheeId) ?? "your coachee"}. Your prep is just below.`
            : "Nothing is urgent. The next step for each coachee is below; book a session from their Sessions tab."}
        </p>
        <div className="row">
          <Link className="btn" href="/coachees/new">Add a coachee</Link>
          <Link className="btn ghost" href="/insights">See all insights</Link>
          {suggested.length ? <Link className="btn ghost" href="/resources?tab=suggested">{suggested.length} resource{suggested.length > 1 ? "s" : ""} found for your coachees</Link> : null}
        </div>
      </div>

      <NextBriefing db={db} coachId={actor.userId} />
      {await (async () => {
        const real = rows.filter((r) => r.status !== "example");
        const mine = real.length ? real : rows;
        if (!mine.length) return (
          <section className="panel"><span className="eyebrow">Start here</span><h2>Your first coachee in four steps</h2>
            <ol className="cp-steps" style={{ margin: "10px 0" }}><li className="now"><i /><span>1 · Add a coachee</span></li><li><i /><span>2 · Send a questionnaire</span></li><li><i /><span>3 · Prepare and run the session</span></li><li><i /><span>4 · Agree a goal and an experiment</span></li></ol>
            <p className="note">After that, this page tells you the one next thing for each coachee. You never have to guess where to go.</p>
            <div className="row"><Link className="btn" href="/coachees/new">Add your first coachee</Link></div></section>
        );
        const st = await pathStates(db, mine.map((r) => r.id));
        return (
          <section className="panel"><h2>What to do next</h2><p className="note">One step per coachee. Press the button and you land on exactly the right screen.</p>
            <div className="cp-list">{mine.map((r) => { const nx = nextStep(st.get(r.id)!); return (
              <div key={r.id} className="cp-row"><div className="cp-who"><b>{r.label}</b><small>{nx.title}. {nx.why}</small></div>
                <Link className="btn" href={nx.href ?? `/coachees/${r.id}?tab=${nx.tab}${nx.view ? `&v=${nx.view}` : ""}`}>{nx.label}</Link></div>); })}</div>
          </section>
        );
      })()}

      {rows.length > 0 ? (
        <div className="grid">
          <div className="panel"><h3>Sessions, last 8 weeks</h3><Bars data={weeks} /></div>
          <div className="panel"><h3>Where your coachees are</h3><Segments parts={[{ label: "Getting started", value: stages.start, color: "#e8913a" }, { label: "Understanding", value: stages.understand, color: "#3aa6e8" }, { label: "In coaching", value: stages.coaching, color: "#00cabb" }]} />
            <div style={{ marginTop: 16, display: "flex", justifyContent: "center" }}><Ring value={kept} total={closedCm} label="experiments kept" /></div></div>
        </div>
      ) : null}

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

      {unwritten ? (
        <div className="panel"><h2>Anonymous feedback is ready</h2>
          <p className="note">Enough coachees have rated their sessions for feedback to be released. Nothing in it can be traced to a person. Ask the AI to write up the comments as development feedback (1 credit).</p>
          <Link className="btn" href="/feedback">Open Coachee feedback</Link></div>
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
                <div className="row" style={{ justifyContent: "space-between" }}><div className="row" style={{ gap: 10 }}><Avatar photo={photoOf(getCipher(), c)} label={c.label} size={36} /><h3>{c.label}</h3></div>{c.status === "example" ? <span className="pill">Example</span> : w ? <span className="pill warn">{w} to look at</span> : <span className="pill ok">On track</span>}</div>
                <p className="note" style={{ margin: "6px 0 0" }}>{mine[0]?.title ?? "Open"}</p></Link>;
            })}
          </div>
        </>
      ) : null}
    </Shell>
  );
}
