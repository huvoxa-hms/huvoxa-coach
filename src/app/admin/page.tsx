import Shell from "@/components/Shell";
import { requireAdmin } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listCoaches, listInvites } from "@/lib/admin/admin";
import { grantCreditsAction, inviteCoachAction, revokeCoachInviteAction, suspendAction } from "@/app/actions/phase2";

export const metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const a = await requireAdmin();
  const { error, saved } = await searchParams;
  const db = getDb();
  const [coaches, invites] = await Promise.all([listCoaches(db, a), listInvites(db, a)]);
  return (
    <Shell name={a.name}>
      <h1>Administration</h1>
      <p className="lead">Coaches, credits and usage. You see counts only, never coachee or session content.</p>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {saved ? <div className="alert" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>Saved.</div> : null}

      <div className="panel">
        <h2>Invite a coach</h2>
        <form action={inviteCoachAction} className="row">
          <input name="email" type="email" aria-label="Email" placeholder="coach@example.com" style={{ width: 260 }} />
          <input name="credits" type="number" min={0} aria-label="Starting credits" placeholder="Starting credits" style={{ width: 150 }} />
          <button className="btn">Invite</button>
        </form>
        {invites.length ? <table className="t"><tbody>{invites.map((i) => (
          <tr key={i.id}><td>{i.email}</td><td className="note">{i.startingCredits} credits</td><td>{i.usedAt ? <span className="pill ok">Joined</span> : <span className="pill">Waiting</span>}</td>
            <td><form action={revokeCoachInviteAction.bind(null, i.email)}><button className="btn ghost">Revoke</button></form></td></tr>
        ))}</tbody></table> : null}
      </div>

      <div className="panel">
        <h2>Coaches (last 30 days)</h2>
        <table className="t"><thead><tr><th>Coach</th><th>Coachees</th><th>Sessions</th><th>AI calls</th><th>Credits used</th><th>Balance</th><th></th></tr></thead><tbody>
          {coaches.map((c) => (
            <tr key={c.id}>
              <td>{c.name}<br /><span className="note">{c.email}{c.role === "supervisor" ? " (supervisor)" : ""}{c.suspendedAt ? " (suspended)" : ""}</span></td>
              <td>{c.coachees}</td><td>{c.sessions}</td><td>{c.aiRequests}</td><td>{c.creditsUsed}</td><td>{c.mode === "managed" ? c.balance : <span className="note">own key</span>}</td>
              <td>
                <form action={grantCreditsAction.bind(null, c.id)} className="row" style={{ flexWrap: "nowrap" }}>
                  <input name="amount" type="number" aria-label="Credits" placeholder="+/- credits" style={{ width: 100 }} />
                  <input name="reason" aria-label="Reason" placeholder="Reason" style={{ width: 120 }} />
                  <button className="btn ghost">Adjust</button>
                </form>
                <form action={suspendAction.bind(null, c.id, !c.suspendedAt)}><button className="btn ghost">{c.suspendedAt ? "Reinstate" : "Suspend"}</button></form>
              </td>
            </tr>
          ))}
        </tbody></table>
        <p className="note">Token use is recorded per request. Set credit prices once real session costs are measured (spec s10).</p>
      </div>
    </Shell>
  );
}
