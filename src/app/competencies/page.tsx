import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachees, sessions } from "@/lib/db/schema";
import { orgsForEmail } from "@/lib/team/service";
import { listFrameworks, trend } from "@/lib/competencies/service";
import { RATING_SCALE } from "@/lib/competencies/frameworks";
import { Lines } from "@/components/charts";
import { createFrameworkAction, saveRatingsAction } from "@/app/actions/competencies";

export const metadata = { title: "Coaching competencies" };

export default async function Page({ searchParams }: { searchParams: Promise<{ fw?: string; error?: string; saved?: string }> }) {
  const { actor, name, email } = await requireCoach();
  const ownedOrgs = (await orgsForEmail(getDb(), email)).filter((o) => o.isOwner);
  const { fw, error, saved } = await searchParams;
  const db = getDb();
  const frameworks = await listFrameworks(db, actor.userId);
  const current = frameworks.find((f) => f.id === fw) ?? frameworks[0]!;
  const [t, recent] = await Promise.all([
    trend(db, actor.userId, current.id),
    db.select({ id: sessions.id, number: sessions.number, at: sessions.createdAt, ref: coachees.id }).from(sessions).innerJoin(coachees, eq(coachees.id, sessions.coacheeId)).where(eq(sessions.coachId, actor.userId)).orderBy(desc(sessions.createdAt)).limit(15),
  ]);
  const maxLen = Math.max(0, ...(t?.items.map((i) => i.series.length) ?? [0]));
  return (
    <Shell name={name}>
      <h1>Coaching competencies</h1>
      <p className="lead">Rate your own sessions against the competency set you choose. Not tied to one body: use a built-in set or write your own. Your ratings are private and hold nothing about the coachee.</p>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {saved ? <div className="alert">Saved.</div> : null}

      <div className="row" style={{ margin: "12px 0" }}>
        {frameworks.map((f) => <Link key={f.id} href={`/competencies?fw=${f.id}`} className={`btn ${f.id === current.id ? "" : "ghost"}`}>{f.name}</Link>)}
      </div>

      <div className="panel">
        <h2>Rate a session: {current.name}</h2>
        {recent.length === 0 ? <p className="note">No sessions yet. Rate one after your first session.</p> : (
          <form action={saveRatingsAction.bind(null, current.id)}>
            <label className="f" htmlFor="session">Session</label>
            <select id="session" name="session">{recent.map((s, i) => <option key={s.id} value={s.id}>Session {s.number} ({new Date(s.at).toISOString().slice(0, 10)}){i === 0 ? " latest" : ""}</option>)}</select>
            {current.competencies.map((c) => (
              <fieldset key={c.key} style={{ border: 0, padding: 0, margin: "12px 0" }}>
                <legend><strong>{c.name}</strong> <span className="note">{c.hint}</span></legend>
                <div className="row">{RATING_SCALE.map((r) => <label key={r.v} className="f" style={{ margin: 0 }}><input type="radio" name={`r_${c.key}`} value={r.v} /> {r.v} {r.label}</label>)}</div>
              </fieldset>
            ))}
            <div className="row"><button className="btn">Save ratings</button></div>
          </form>
        )}
      </div>

      {t && maxLen > 0 ? (
        <div className="panel">
          <h2>Your trend</h2>
          {t.hints.length ? <ul className="clean">{t.hints.map((h) => <li key={h}>{h}</li>)}</ul> : null}
          <table className="t"><thead><tr><th>Competency</th><th>Latest</th><th>Average</th><th>Rated</th></tr></thead><tbody>
            {t.items.map((i) => <tr key={i.key}><td>{i.name}</td><td>{i.count ? i.latest : "-"}</td><td>{i.count ? i.average.toFixed(1) : "-"}</td><td>{i.count}</td></tr>)}
          </tbody></table>
          {maxLen >= 2 ? <Lines labels={Array.from({ length: maxLen }, (_, n) => `#${n + 1}`)} series={t.items.filter((i) => i.count).slice(0, 8).map((i) => ({ name: i.name, values: i.series }))} max={5} /> : null}
        </div>
      ) : null}

      <div className="panel">
        <h2>Write your own set</h2>
        <p className="note">One competency per line. Add what it looks like after a colon if you like. For example: Holds silence: lets the pause do the work.</p>
        <form action={createFrameworkAction}>
          <label className="f" htmlFor="name">Name</label><input id="name" name="name" type="text" required />
          <label className="f" htmlFor="competencies">Competencies</label><textarea id="competencies" name="competencies" rows={6} required />
          {ownedOrgs.length ? <><label className="f" htmlFor="org">Share with</label><select id="org" name="org"><option value="">Only me</option>{ownedOrgs.map((o) => <option key={o.id} value={o.id}>Everyone in {o.name}</option>)}</select></> : null}
          <div className="row" style={{ marginTop: 12 }}><button className="btn ghost">Create set</button></div>
        </form>
      </div>
    </Shell>
  );
}
