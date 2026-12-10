import Link from "next/link";
import CopyLink from "@/components/CopyLink";
import Shell from "@/components/Shell";
import { requireCoach } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getCipher } from "@/lib/security/crypto";
import { requireOwnCoachee } from "@/lib/security/access";
import { GROUPS, ITEM_COUNT } from "@/lib/hds360/items";
import { latestHds, listRounds, roundReport } from "@/lib/hds360/service";
import { addRaterAction, closeRoundAction, createRoundAction, removeRaterAction } from "@/app/actions/phase2";

export const dynamic = "force-dynamic";
export const metadata = { title: "HDS 360" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const { actor, name } = await requireCoach();
  const db = getDb();
  const c = await requireOwnCoachee(db, actor, id);
  const hds = await latestHds(db, c.id);
  const rounds = await listRounds(db, getCipher(), actor, id);
  const base = process.env.APP_URL ?? "";
  // Before-and-after: how others rate each derailer (1 to 5), one column per closed round.
  const closed = rounds.filter((r) => r.status === "closed").sort((a, b) => +a.createdAt - +b.createdAt);
  const reports = closed.length > 1 ? await Promise.all(closed.map(async (r) => ({ r, rep: await roundReport(db, getCipher(), actor, id, r.id) }))) : [];
  return (
    <Shell name={name}>
      <p className="note"><Link href={`/coachees/${id}`}>{c.label}</Link></p>
      <h1>HDS 360</h1>
      <p className="lead">The coachee does not complete anything here. Their own Hogan HDS percentiles are compared with how the line manager, peers and direct reports see them, on {ITEM_COUNT} business-language statements.</p>
      {error ? <div className="alert bad" role="alert">{error}</div> : null}
      <div className="panel">
        <h2>Step 1. The coachee&apos;s Hogan HDS report</h2>
        {hds ? <p>Imported {hds.importedAt.toLocaleDateString("en-GB")}. The 360 will be compared with these percentiles.</p>
          : <p className="note">No HDS scores yet. Open the coachee&apos;s Insights tab, open the Hogan HDS card and add the report (or type the 11 scores). <Link href={`/coachees/${id}`}>Go to the coachee</Link>.</p>}
      </div>
      <div className="panel">
        <h2>Step 2. Start a round</h2><p className="note">Run one round before coaching and another after, to show change. You can start as many rounds as you like.</p>
        <form action={createRoundAction.bind(null, id)} className="row">
          <input name="title" list="rt" aria-label="Round name" defaultValue="Before coaching" style={{ width: 260 }} /><datalist id="rt"><option value="Before coaching" /><option value="After coaching" /><option value="Six-month follow-up" /></datalist>
          <button className="btn">Start a round</button>
        </form>
        <p className="note">Needs at least {GROUPS.map((g) => `${g.min} ${g.min === 1 ? g.label.toLowerCase() : g.plural.toLowerCase()}`).join(", ")} to show each group. Smaller groups stay hidden so no one can be identified.</p>
      </div>
      {reports.length > 1 ? (
        <div className="panel"><h2>Before and after</h2><p className="note">How others rate the coachee on each derailer, 1 to 5. A lower number means others see it less.</p>
          <table className="t"><thead><tr><th>Derailer</th>{reports.map(({ r }) => <th key={r.id}>{r.title}</th>)}<th>Change</th></tr></thead>
            <tbody>{reports[0]!.rep.result.derailers.map((d, i) => { const vals = reports.map(({ rep }) => rep.result.derailers[i]?.others ?? null); const first = vals[0], last = vals[vals.length - 1]; const ch = first != null && last != null ? Math.round((last - first) * 10) / 10 : null;
              return <tr key={d.scale}><td>{d.label}</td>{vals.map((v, j) => <td key={j}>{v ?? "–"}</td>)}<td>{ch == null ? "" : <span className={`pill ${ch < 0 ? "ok" : ch > 0 ? "warn" : ""}`}>{ch > 0 ? "+" : ""}{ch}</span>}</td></tr>; })}</tbody></table></div>
      ) : null}
      {rounds.map((r) => (
        <div key={r.id} className="panel" id={r.id}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2 style={{ margin: 0 }}>{r.title} <span className={`pill ${r.status === "open" ? "warn" : "ok"}`}>{r.status}</span></h2>
            <Link className="btn ghost" href={`/coachees/${id}/360/${r.id}`}>Open report</Link>
          </div>
          <table className="t" style={{ marginTop: 10 }}><thead><tr><th>Group</th><th>Invited</th><th>Submitted</th><th></th></tr></thead>
            <tbody>{GROUPS.map((g) => { const rs = r.raters.filter((x) => x.group === g.id); const sub = rs.filter((x) => x.submitted).length; return <tr key={g.id}><td>{g.plural}</td><td>{rs.length}</td><td>{sub} {sub < g.min ? <span className="note">(needs {g.min} to show)</span> : <span className="pill ok">shown</span>}</td><td></td></tr>; })}</tbody></table>
          {r.status === "open" ? (
            <>
              <form action={addRaterAction.bind(null, id, r.id)} className="row" style={{ marginTop: 10 }}>
                <select name="group" aria-label="Group">{GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select>
                <input name="email" type="email" aria-label="Email the link to (optional, not stored)" placeholder="Email it to (optional)" style={{ width: 200 }} />
                <input name="label" aria-label="Your note on who this is" placeholder="Note for you (not in the report)" style={{ width: 260 }} />
                <button className="btn">Add rater and create link</button>
              </form>
              <ul className="clean" style={{ marginTop: 10 }}>
                {r.raters.map((x) => (
                  <li key={x.id} style={{ margin: "6px 0" }}>
                    <span className="pill">{GROUPS.find((g) => g.id === x.group)?.label}</span> {x.label || "Rater"} {x.submitted ? <span className="pill ok">submitted</span> : <><code style={{ fontSize: 12 }}>{`${base}/r/${x.token}`}</code> <CopyLink text={`${base}/r/${x.token}`} /> <form action={removeRaterAction.bind(null, id, r.id, x.id)} style={{ display: "inline" }}><button className="btn ghost">Remove</button></form></>}
                  </li>
                ))}
              </ul>
              <p className="note"><b>How raters get their link:</b> type their email above and it is sent for you (the address is kept only to send up to a few reminders). Or press Copy link and send it yourself. Each person gets their own link. Raters see only the statements, never the names of the scales.</p>
              <form action={closeRoundAction.bind(null, id, r.id)}><button className="btn ghost">Close the round and see the report</button></form>
            </>
          ) : null}
        </div>
      ))}
    </Shell>
  );
}
