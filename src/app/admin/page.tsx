import Shell from "@/components/Shell";
import { requireAdmin } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listCoaches, listFrameworkRequests, listInvites } from "@/lib/admin/admin";
import { adjustPoolAction, createOrganisationAction, setSeatsAction } from "@/app/actions/team";
import { listContactRequests, KINDS, MODES } from "@/lib/contact/service";
import { getCipher } from "@/lib/security/crypto";
import { handleContactAction } from "@/app/actions/contact";
import { listOrganisations } from "@/lib/team/service";
import { frameworkStatusAction, grantCreditsAction, inviteCoachAction, revokeCoachInviteAction, suspendAction } from "@/app/actions/phase2";

export const metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const a = await requireAdmin();
  const { error, saved } = await searchParams;
  const db = getDb();
  const [coaches, invites, requests, orgs] = await Promise.all([listCoaches(db, a), listInvites(db, a), listFrameworkRequests(db, a), listOrganisations(db, a)]);
  const enquiries = await listContactRequests(db, getCipher());
  return (
    <Shell name={a.name}>
      <h1>Administration</h1>
      <p className="note"><a href="/admin/checks">Check connections to outside services</a></p>
      <p className="lead">Coaches, credits and usage. You see counts only, never coachee or session content.</p>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {saved ? <div className="alert" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>Saved.</div> : null}

      <div className="panel" id="enquiries">
        <h2>Enquiries from the website ({enquiries.filter((e) => e.status === "new").length} new)</h2>
        <p className="note">Requests for a coach and requests for access. Only you can read these. Reply by email, then mark them handled.</p>
        {enquiries.length ? <ul className="clean">{enquiries.map((e) => (
          <li key={e.id} style={{ margin: "12px 0" }}>
            <span className="pill">{e.status}</span> <b>{KINDS.find(([k]) => k === e.kind)?.[1]}</b> · {e.at.toLocaleDateString("en-GB")}
            <div>{e.name} · <a href={`mailto:${e.email}`}>{e.email}</a>{e.phone ? ` · ${e.phone}` : ""}</div>
            {e.kind === "find_coach" ? <div className="note">{[e.city, e.country].filter(Boolean).join(", ")} · {MODES.find(([m]) => m === e.mode)?.[1]}{e.language ? ` · ${e.language}` : ""}{e.topic ? ` · ${e.topic}` : ""}</div> : e.org || e.country ? <div className="note">{[e.org, e.country].filter(Boolean).join(" · ")}</div> : null}
            {e.message ? <div className="note" style={{ whiteSpace: "pre-wrap" }}>{e.message}</div> : null}
            <form action={handleContactAction.bind(null, e.id, e.status === "new" ? "handled" : "new")}><button className="btn ghost">{e.status === "new" ? "Mark handled" : "Reopen"}</button></form>
          </li>))}</ul> : <p className="note">Nothing yet.</p>}
      </div>
      <div className="panel">
        <h2>Invite a coach</h2>
        <p className="note">The coach then opens <b>{(process.env.APP_URL ?? "").replace(/\/$/, "")}/signup</b> and signs up with the invited email address. No one else can sign up. An invitation email is sent for you.</p>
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
        <h2>Teams</h2>
        <p className="note">A team has an owner (a coach) and a number of seats. The owner invites coaches into the seats and sees counts only. Each coach keeps their own coachees and credits.</p>
        <form action={createOrganisationAction} className="row">
          <input name="name" aria-label="Team name" placeholder="Team name" style={{ width: 200 }} required />
          <input name="owner" type="email" aria-label="Owner email" placeholder="owner@example.com" style={{ width: 240 }} required />
          <input name="seats" type="number" min={1} aria-label="Seats" placeholder="Seats" style={{ width: 90 }} required />
          <button className="btn">Create team</button>
        </form>
        {orgs.length ? <table className="t"><tbody>{orgs.map((o) => (
          <tr key={o.id}><td>{o.name}<br /><span className="note">{o.ownerEmail}</span></td><td>{o.used} of {o.seatLimit} seats<br /><span className="note">Pool: {o.creditsPool} credits</span></td>
            <td><form action={setSeatsAction.bind(null, o.id)} className="row" style={{ flexWrap: "nowrap" }}><input name="seats" type="number" min={1} defaultValue={o.seatLimit} aria-label="Seats" style={{ width: 80 }} /><button className="btn ghost">Set seats</button></form><form action={adjustPoolAction.bind(null, o.id)} className="row" style={{ flexWrap: "nowrap", marginTop: 6 }}><input name="amount" type="number" aria-label="Pool credits to add (negative removes)" placeholder="+/- credits" style={{ width: 100 }} required /><input name="reason" type="text" aria-label="Reason" placeholder="Reason" style={{ width: 160 }} required /><button className="btn ghost">Adjust pool</button></form></td></tr>
        ))}</tbody></table> : null}
      </div>

      <div className="panel">
        <h2>Framework requests</h2>
        {requests.length === 0 ? <p className="note">None.</p> : (
          <table className="t"><thead><tr><th>Tool</th><th>From</th><th>Note</th><th>Status</th></tr></thead><tbody>
            {requests.map((r) => (
              <tr key={r.id}><td>{r.toolName}</td><td className="note">{r.coachName}</td><td className="note">{r.note || "-"}</td>
                <td>{(["open", "in_progress", "done"] as const).map((st) => r.status === st
                  ? <span key={st} className="pill ok">{st.replace("_", " ")}</span>
                  : <form key={st} style={{ display: "inline" }} action={frameworkStatusAction.bind(null, r.id, st)}><button className="btn ghost">{st.replace("_", " ")}</button></form>)}</td></tr>
            ))}
          </tbody></table>
        )}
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
