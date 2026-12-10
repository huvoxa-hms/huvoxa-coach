import Link from "next/link";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import Avatar from "@/components/Avatar";
import { photoOf } from "@/lib/photo/service";
import { getCipher } from "@/lib/security/crypto";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachees, sessions, goals } from "@/lib/db/schema";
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
  const sig = await signalsForCoach(db, actor.userId);
  const example = rows.find((r) => r.status === "example");
  return (
    <Shell name={name}>
      <div className="pagehead row" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
        <div><span className="eyebrow">Your coachees</span><h1>The people you coach</h1></div>
        <Link className="btn" href="/coachees/new">Add a coachee</Link>
      </div>
      <p className="lead">Names stay in your secure vault. Everywhere else you see a neutral label. Open a coachee to see where they are, what to do next and what the data says.</p>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {rows.length === 0 ? (
        <div className="hero"><span className="eyebrow">Start here</span><h2>Add your first coachee</h2>
          <p className="lead" style={{ color: "rgba(238,250,248,.8)" }}>You add a label, they give consent, and the app walks you through the rest: goal, first session, questionnaires and progress.</p>
          <div className="row"><Link className="btn" href="/coachees/new">Add a coachee</Link>
            <form action={loadExampleAction}><button className="btn ghost">See a filled-in example first</button></form></div>
        </div>
      ) : (
        <div className="grid">
          {rows.map((c) => {
            const mine = ss.filter((s) => s.coacheeId === c.id);
            const goal = gs.find((g) => g.coacheeId === c.id);
            const flags = sig.filter((x) => x.coacheeId === c.id && x.tone === "warn").length;
            return (
              <Link key={c.id} href={`/coachees/${c.id}`} className="card" style={{ textDecoration: "none", color: "inherit" }}>
                <div className="row" style={{ justifyContent: "space-between" }}><div className="row" style={{ gap: 10 }}><Avatar photo={photoOf(getCipher(), c)} label={c.label} size={36} /><h3>{c.label}</h3></div>{c.status === "example" ? <span className="pill">Example</span> : flags ? <span className="pill warn">{flags} to look at</span> : <span className="pill ok">On track</span>}</div>
                <p className="note" style={{ margin: "8px 0 0" }}>{goal ? `Goal: ${goal.text.length > 80 ? goal.text.slice(0, 80) + "…" : goal.text}` : "No goal yet"}</p>
                <p className="note" style={{ margin: "4px 0 0" }}>{mine.length} session{mine.length === 1 ? "" : "s"}</p>
              </Link>
            );
          })}
        </div>
      )}
      {example ? <form action={removeExampleAction.bind(null, example.id)} style={{ marginTop: 16 }}><button className="btn ghost">Remove the example coachee</button></form>
        : rows.length > 0 ? <form action={loadExampleAction} style={{ marginTop: 16 }}><button className="btn ghost">Load the example coachee</button></form> : null}
    </Shell>
  );
}
