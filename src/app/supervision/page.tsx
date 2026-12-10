import Link from "next/link";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { coachees, sessions, supervisorShares } from "@/lib/db/schema";
import { SHARE_ITEMS, listSupervisors, supervisionPack } from "@/lib/phase2/supervision";
import { inviteSupervisorAction, revokeShareAction, revokeSupervisorAction, shareAction } from "@/app/actions/phase2";

export const metadata = { title: "Supervision" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; invited?: string; shared?: string }> }) {
  const { actor, name } = await requireCoach();
  const { error, invited, shared } = await searchParams;
  const db = getDb();
  const sups = await listSupervisors(db, actor);
  const accepted = sups.filter((s) => s.supervisorId && s.acceptedAt);
  const done = await db.select({ id: sessions.id, number: sessions.number, label: coachees.label, declined: coachees.supervisorShareDeclinedAt })
    .from(sessions).innerJoin(coachees, eq(coachees.id, sessions.coacheeId))
    .where(and(eq(sessions.coachId, actor.userId), inArray(sessions.status, ["analysed", "closed"]))).orderBy(desc(sessions.createdAt));
  const allowed = done.filter((d) => !d.declined);
  const shares = await db.select().from(supervisorShares).where(and(eq(supervisorShares.coachId, actor.userId), isNull(supervisorShares.revokedAt))).orderBy(desc(supervisorShares.sharedAt));
  const pack = await supervisionPack(db, actor);
  const supName = new Map(sups.map((s) => [s.supervisorId, s.email]));
  return (
    <Shell name={name}>
      <h1>Supervision</h1>
      {error ? <div className="alert bad" role="alert" style={{ marginTop: 12 }}>{error}</div> : null}
      {shared ? <div className="alert" style={{ marginTop: 12, background: "var(--ok-bg)", color: "var(--ok)" }}>Shared. Withdraw it here at any time.</div> : null}

      <div className="panel" style={{ marginTop: 16 }}>
        <h2>Your supervisors</h2>
        <form action={inviteSupervisorAction} className="row"><input name="email" type="email" aria-label="Supervisor email" placeholder="supervisor@example.com" style={{ width: 280 }} /><button className="btn">Invite</button></form>
        {invited ? <p className="note">Invitation sent. If email is not set up yet, send them this link yourself: <code>{invited}</code></p> : null}
        <table className="t"><tbody>{sups.map((s) => (
          <tr key={s.id}><td>{s.email}</td><td>{s.acceptedAt ? <span className="pill ok">Accepted</span> : <span className="pill">Waiting</span>}</td>
            <td><form action={revokeSupervisorAction.bind(null, s.id)}><button className="btn ghost">Withdraw access</button></form></td></tr>
        ))}</tbody></table>
        {sups.length === 0 ? <p className="note">No supervisors yet.</p> : null}
      </div>

      <div className="panel">
        <h2>Share a session</h2>
        <p className="lead">Choose exactly what to share. Material is de-identified. Supervisors never see audio, private notes, risk flags or real names.</p>
        {accepted.length === 0 || allowed.length === 0 ? <p className="note">You need an accepted supervisor and a finished debrief for a coachee who allows sharing.</p> : (
          <form action={shareAction}>
            <label className="f" htmlFor="supervisor">Supervisor</label>
            <select id="supervisor" name="supervisor">{accepted.map((s) => <option key={s.id} value={s.id}>{s.email}</option>)}</select>
            <label className="f" htmlFor="session">Session</label>
            <select id="session" name="session">{allowed.map((s) => <option key={s.id} value={s.id}>{s.label}, session {s.number}</option>)}</select>
            <fieldset style={{ border: 0, padding: 0, margin: "12px 0" }}><legend className="f">Items</legend>
              {Object.entries(SHARE_ITEMS).filter(([k]) => k !== "extracts").map(([k, v]) => <label key={k} style={{ display: "block" }}><input type="checkbox" name="items" value={k} /> {v}</label>)}
            </fieldset>
            <label className="f"><input type="checkbox" name="warning" /> I understand that sharing client information risks disclosing something the coachee did not agree to, and I confirm that their consent covers this.</label>
            <div className="row" style={{ marginTop: 12 }}><button className="btn">Share</button></div>
          </form>
        )}
        {allowed.length ? <p className="note" style={{ marginTop: 10 }}>Want to share specific moments from the conversation instead? {allowed.slice(0, 5).map((s) => <Link key={s.id} href={`/supervision/extracts/${s.id}`} style={{ marginInlineEnd: 10 }}>{s.label}, session {s.number}</Link>)}</p> : null}
        {done.length > allowed.length ? <p className="note">{done.length - allowed.length} session(s) are hidden because the coachee said no to supervision sharing.</p> : null}
      </div>

      {shares.length > 0 ? (
        <div className="panel"><h2>What is shared now</h2>
          <table className="t"><tbody>{shares.map((s) => (
            <tr key={s.id}><td>{supName.get(s.supervisorId) ?? "Supervisor"}</td><td className="note">{(s.items as string[]).map((i) => SHARE_ITEMS[i as keyof typeof SHARE_ITEMS] ?? i).join(", ")}</td><td className="note">{s.sharedAt.toLocaleDateString("en-GB")}</td>
              <td><form action={revokeShareAction.bind(null, s.id)}><button className="btn ghost">Withdraw</button></form></td></tr>
          ))}</tbody></table></div>
      ) : null}

      <div className="panel">
        <h2>Your supervision pack</h2>
        <p className="lead">About you, not your coachees: your questioning patterns, boundary flags and questions to explore. Based on your last {pack.sessions} debrief(s).</p>
        {pack.sessions === 0 ? <p className="note">It fills in after your first debrief.</p> : (
          <>
            <ul className="clean">
              <li>Average coach talk share: <b>{pack.averages.coachTalkPct ?? "n/a"}%</b></li>
              <li>Average open questions: <b>{pack.averages.openPct ?? "n/a"}%</b></li>
              <li>Boundary flags: {pack.boundary.contract} to contract, {pack.boundary.refer} to refer, {pack.boundary.supervision} for supervision</li>
            </ul>
            {pack.recurringImprovements.length ? <><h3>Recurring things to improve</h3><ul className="clean">{pack.recurringImprovements.map((x, i) => <li key={i}>{x}</li>)}</ul></> : null}
            {pack.questionsToExplore.length ? <><h3>Questions to explore in supervision</h3><ul className="clean">{pack.questionsToExplore.map((x, i) => <li key={i}>{x}</li>)}</ul></> : null}
          </>
        )}
      </div>
    </Shell>
  );
}
