import { coacheeEvidenceAction } from "@/app/actions/phase2";

type Row = { id: string; kind: string; result: string; note: string; at: Date };
const K: Record<string, string> = { behaviour: "My observation", stakeholder: "Team feedback", outcome: "Business result" };
const R: Record<string, { l: string; c: string }> = { better: { l: "Better", c: "ok" }, same: { l: "No change", c: "" }, worse: { l: "Worse", c: "bad" }, mixed: { l: "Mixed", c: "warn" } };

/** Under a minute: pick what kind of change it is, how it went, one line. Each kind that is still empty is shown as pending, not hidden. */
export default function ChangeAtWork({ token, rows, back, goal }: { token: string; rows: Row[]; back: "home" | "journey"; goal: string | null }) {
  const have = new Set(rows.map((r) => r.kind));
  return (
    <div className="panel cw" id="change">
      <span className="eyebrow">What is changing at work</span>
      <h2 style={{ margin: "2px 0 4px" }}>{goal ? "Is it working?" : "Record a change"}</h2>
      <p className="note" style={{ margin: "0 0 10px" }}>{goal ? <>Your goal: <b>{goal.replace(/[.]+$/, "")}</b>. </> : null}Add what you see, in under a minute. Your coach sees it labelled as yours.</p>
      <div className="cw-pend">{Object.entries(K).map(([k, l]) => <span key={k} className={have.has(k) ? "ok" : ""}>{have.has(k) ? "✓" : "○"} {l}{have.has(k) ? "" : ": pending"}</span>)}</div>
      {rows.length ? <ul className="clean cw-list">{rows.slice(0, 4).map((r) => <li key={r.id}><span className={`pill ${R[r.result]?.c ?? ""}`}>{R[r.result]?.l ?? r.result}</span> <b>{K[r.kind] ?? r.kind}</b> <small>{r.at.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</small><br />{r.note}</li>)}</ul> : null}
      <details className="ins-add"><summary><span className="btn">+ Add what I noticed</span></summary>
        <form action={coacheeEvidenceAction.bind(null, token)} className="stack" style={{ marginTop: 10 }}>
          <input type="hidden" name="back" value={back} />
          <fieldset className="mx-out"><legend>What kind of change?</legend>
            {Object.entries(K).map(([k, l], i) => <label key={k} className="mx-opt"><input type="radio" name="kind" value={k} defaultChecked={i === 0} /><span>{l}</span></label>)}
          </fieldset>
          <label className="f">How did it go?<select name="result" defaultValue="better">{Object.entries(R).map(([k, v]) => <option key={k} value={k}>{v.l}</option>)}</select></label>
          <label className="f">One line on what you saw<textarea name="note" rows={2} maxLength={600} required placeholder="e.g. I asked a question first and the decision was hers." /></label>
          <div className="row"><button className="btn">Save</button></div>
        </form></details>
    </div>
  );
}
