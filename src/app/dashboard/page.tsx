import Link from "next/link";
import { and, desc, eq, isNull } from "drizzle-orm";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachees, sessions } from "@/lib/db/schema";
import { Lines } from "@/components/charts";
import { coachGrowth, needsAttention } from "@/lib/progress/service";
import { loadExampleAction, removeExampleAction } from "@/app/actions/coachee";

export const metadata = { title: "Coachees" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { actor, name } = await requireCoach();
  const db = getDb();
  const rows = await db.select().from(coachees).where(and(eq(coachees.coachId, actor.userId), isNull(coachees.deletedAt)));
  const recent = await db.select().from(sessions).where(eq(sessions.coachId, actor.userId)).orderBy(desc(sessions.createdAt)).limit(8);
  const label = new Map(rows.map((r) => [r.id, r.label]));
  const attention = await needsAttention(db, actor.userId);
  const growth = await coachGrowth(db, actor.userId);

  return (
    <Shell name={name}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>Coachees</h1>
        <Link className="btn" href="/coachees/new">Add a coachee</Link>
      </div>
      <p className="lead">Names stay in your secure vault. Everywhere else you see a neutral label.</p>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {attention.length ? (
        <div className="panel"><h2>Needs attention</h2>
          <ul className="clean">{attention.map((a) => <li key={a.coacheeId} style={{ margin: "6px 0" }}><Link href={`/coachees/${a.coacheeId}`}><strong>{a.label}</strong></Link>: {a.items.join("; ")}</li>)}</ul>
        </div>
      ) : null}
      {rows.length === 0 ? (
        <div className="panel">
          <p style={{ margin: "0 0 10px" }}>No coachees yet. Add your first one to prepare a session, or load a filled-in example to see every screen with data.</p>
          <form action={loadExampleAction}><button className="btn ghost">Load the example coachee</button></form>
        </div>
      ) : (
        <div className="grid">
          {rows.map((c) => (
            <Link key={c.id} href={`/coachees/${c.id}`} className="card" style={{ textDecoration: "none", color: "inherit" }}>
              <h3>{c.label}{c.status === "example" ? <span className="chip">Example</span> : null}</h3>
              <p className="note" style={{ margin: "4px 0 0" }}>Open</p>
            </Link>
          ))}
        </div>
      )}
      {rows.some((r) => r.status === "example") ? (
        <form action={removeExampleAction.bind(null, rows.find((r) => r.status === "example")!.id)} style={{ marginTop: 12 }}>
          <button className="btn ghost">Remove the example coachee</button>
        </form>
      ) : rows.length > 0 ? (
        <form action={loadExampleAction} style={{ marginTop: 12 }}><button className="btn ghost">Load the example coachee</button></form>
      ) : null}
      {growth.length > 1 ? (
        <div className="panel" style={{ marginTop: 20 }}><h2>Your coaching over time</h2>
          <p className="note">Counted by rule from your session transcripts. Open questions up and coach talk down usually mean more room for the coachee.</p>
          <Lines labels={growth.map((g) => g.label)} max={100} unit="%" series={[{ name: "Open questions", values: growth.map((g) => g.openPct) }, { name: "Coach talk share", values: growth.map((g) => g.coachTalkPct), dashed: true }, { name: "Change and transfer time", values: growth.map((g) => g.change + g.transfer) }]} />
        </div>
      ) : null}
      <h2 style={{ margin: "28px 0 8px" }}>Recent sessions</h2>
      <div className="panel tw">
        <table className="t"><thead><tr><th>Coachee</th><th>Session</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {recent.length === 0 ? <tr><td colSpan={4}>Nothing yet.</td></tr> : recent.map((s) => (
              <tr key={s.id}><td>{label.get(s.coacheeId) ?? "Coachee"}</td><td>{s.number}</td><td><span className="pill">{s.status.replace("_", " ")}</span></td><td><Link href={`/sessions/${s.id}`}>Open</Link></td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
