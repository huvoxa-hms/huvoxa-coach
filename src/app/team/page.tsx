import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { orgsForEmail, teamOverview } from "@/lib/team/service";
import { inviteMemberAction, removeMemberAction } from "@/app/actions/team";
import { buyTeamCreditsAction } from "@/app/actions/phase2";
import { formatMoney, packs } from "@/lib/billing/packs";

export const metadata = { title: "Team" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ org?: string; error?: string; saved?: string }> }) {
  const { actor, name, email } = await requireCoach();
  const { org, error, saved } = await searchParams;
  const db = getDb();
  const mine = await orgsForEmail(db, email);
  if (!mine.length) return <Shell name={name}><h1>Team</h1><p className="lead">You are not part of a team plan. Ask your administrator to set one up.</p></Shell>;
  const current = mine.find((o) => o.id === org) ?? mine[0]!;
  return (
    <Shell name={name}>
      <h1>{current.name}</h1>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      {saved ? <div className="alert" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>Saved.</div> : null}
      {!current.isOwner ? <p className="lead">You are a member of this team. The owner can see how many coachees and sessions you have, never who they are or what was said.</p> : null}
      {current.isOwner ? await Owner({ orgId: current.id, who: { id: actor.userId, email } }) : null}
    </Shell>
  );
}

async function Owner({ orgId, who }: { orgId: string; who: { id: string; email: string } }) {
  const t = await teamOverview(getDb(), who, orgId);
  return (
    <>
      <p className="lead">{t.seatsUsed} of {t.org.seatLimit} seats used. You see counts only, never coachee names, labels or session content. Each coach keeps their own coachees. AI credits can be shared through the team pool below.</p>
      <div className="panel">
        <h2>Team credit pool: {t.org.creditsPool} credits</h2>
        <p className="note">Credits you buy here are shared by every coach on the team. A coach's AI use is paid from the pool first, then from their own balance. You see how many pool credits each coach used, nothing about what it was used for.</p>
        <div className="row">{packs().map((k) => <form key={k.id} action={buyTeamCreditsAction.bind(null, orgId, k.id)}><button className="btn ghost">{k.label} · {formatMoney(k.amountMinor)}</button></form>)}</div>
      </div>
      <div className="panel">
        <h2>Members (last 30 days)</h2>
        <table className="t"><thead><tr><th>Coach</th><th>Coachees</th><th>Sessions</th><th>Pool credits used</th><th></th></tr></thead><tbody>
          {t.members.map((m) => (
            <tr key={m.email}><td>{m.name ?? m.email}<br /><span className="note">{m.email}{m.isOwner ? " (owner)" : ""}{m.joined ? "" : " (invited, not signed up yet)"}</span></td><td>{m.coachees}</td><td>{m.sessions}</td><td>{m.poolCreditsUsed}</td>
              <td>{m.isOwner ? null : <form action={removeMemberAction.bind(null, orgId, m.email)}><button className="btn ghost">Remove</button></form>}</td></tr>
          ))}
        </tbody></table>
        <p className="note">Removing someone frees the seat. They keep their own account and coachees.</p>
      </div>
      <div className="panel">
        <h2>Invite a coach</h2>
        {t.seatsUsed >= t.org.seatLimit ? <p className="note">All seats are in use. Ask your administrator for more.</p> : (
          <form action={inviteMemberAction.bind(null, orgId)} className="row"><input name="email" type="email" aria-label="Email" placeholder="coach@example.com" style={{ width: 260 }} required /><button className="btn">Invite</button></form>
        )}
        <p className="note">They sign up with that email address. Competency sets you share with the team appear on their Competencies page.</p>
      </div>
    </>
  );
}
