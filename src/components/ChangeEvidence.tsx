import { Lines } from "@/components/charts";
import { addEvidenceAction, removeEvidenceAction, saveBaselineAction, shareEvidenceAction } from "@/app/actions/evidence";
import type { EvidenceRow, Kind, Result } from "@/lib/evidence/service";

const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const RESULT: Record<Result, { label: string; cls: string }> = { better: { label: "Better", cls: "ok" }, same: { label: "No change", cls: "" }, worse: { label: "Worse", cls: "bad" }, mixed: { label: "Mixed", cls: "warn" } };
const LANES: { kind: Kind; title: string; ask: string; eg: string }[] = [
  { kind: "behaviour", title: "What you observed", ask: "What did you see them do, or not do?", eg: "Asked a question before touching the number." },
  { kind: "stakeholder", title: "What others say", ask: "What did their team, manager or peers say?", eg: "Team says decisions now feel like theirs." },
  { kind: "outcome", title: "Business result", ask: "What measurable result moved?", eg: "Close took six days instead of eight." },
];

/**
 * "Is it changing?" Four kinds of evidence, kept apart so a confident coachee is never mistaken for a changed leader.
 * Confidence is self-reported; the other three are recorded by the coach with a source and can be approved for a sponsor one by one.
 */
export default function ChangeEvidence({ coacheeId, goal, baseline, measureLabel, reviewOn, ratings, evidence }: {
  measureLabel: string; coacheeId: string; goal: string | null; baseline: string; reviewOn: Date | null; ratings: { rating: number; createdAt: Date }[]; evidence: EvidenceRow[];
}) {
  if (!goal) return <div className="panel ins-empty"><h2>Agree a goal first</h2><p className="note">Change is measured against a goal. Set it in the Plan tab, then come back to record where the coachee starts and what moves.</p></div>;
  const overdue = reviewOn && reviewOn.getTime() < Date.now();
  return (
    <div className="ce">
      <div className="panel ce-goal">
        <span className="eyebrow">The goal</span><h2>{goal}</h2>
        <div className="ce-base">
          <div><span>Starting point</span><p>{baseline || "Not recorded yet. Without it, progress has nothing to be compared with."}</p></div>
          <div><span>Review on</span><p>{reviewOn ? <>{reviewOn.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}{overdue ? <b className="pill warn" style={{ marginInlineStart: 8 }}>Due</b> : null}</> : "No date set."}</p></div>
        </div>
        <details className="ins-add"><summary><span className="btn ghost">{baseline ? "Edit starting point" : "Record the starting point"}</span></summary>
          <form action={saveBaselineAction.bind(null, coacheeId)} className="stack" style={{ marginTop: 10 }}>
            <label className="f">Where do they start? (what they do today, in observable terms)<textarea name="baseline" rows={3} maxLength={600} defaultValue={baseline} placeholder="e.g. Steps in on day two of every close and redoes the numbers herself." /></label>
            <label className="f">One number to track (the coachee reports it at each check-in)<input name="measure" maxLength={60} defaultValue={measureLabel} placeholder="e.g. Days to close the month" /></label>
            <label className="f">Review date<input type="date" name="review" defaultValue={reviewOn ? reviewOn.toISOString().slice(0, 10) : ""} /></label>
            <div className="row"><button className="btn">Save</button></div>
          </form></details>
      </div>

      <div className="ce-lanes">
        <div className="panel ce-lane"><div className="ce-h"><h3>How confident they feel</h3><span className="pill">Self-reported</span></div>
          {ratings.length ? <p className="ce-big">{ratings[ratings.length - 1]!.rating}<small>/10{ratings.length > 1 ? ` · started at ${ratings[0]!.rating}` : ""}</small></p> : <p className="note">No rating yet. The coachee rates this in their app.</p>}
          {ratings.length > 1 ? <Lines labels={ratings.map((r) => fmt(r.createdAt))} series={[{ name: "Confidence", values: ratings.map((r) => r.rating) }]} max={10} /> : null}
          <p className="note" style={{ margin: 0 }}>Feeling more confident is not the same as leading differently. Compare it with the lanes beside it.</p>
        </div>
        {LANES.map((l) => {
          const items = evidence.filter((e) => e.kind === l.kind);
          return (
            <div key={l.kind} className="panel ce-lane"><div className="ce-h"><h3>{l.title}</h3>{items[0] ? <span className={`pill ${RESULT[items[0].result].cls}`}>Latest: {RESULT[items[0].result].label}</span> : <span className="pill">None yet</span>}</div>
              {items.length === 0 ? <p className="note">{l.ask}</p> : (
                <ul className="ce-list">{items.slice(0, 4).map((e) => (
                  <li key={e.id}><div className="ce-meta"><span className={`pill ${RESULT[e.result].cls}`}>{RESULT[e.result].label}</span><small>{fmt(e.observedOn)}{e.source ? ` · ${e.source}` : ""}</small></div>
                    <p>{e.note}</p>
                    <div className="row" style={{ gap: 6 }}>
                      <form action={shareEvidenceAction.bind(null, coacheeId, e.id, !e.shareable)}><button className="btn ghost sm">{e.shareable ? "Approved for sponsor · withdraw" : "Approve for sponsor"}</button></form>
                      <form action={removeEvidenceAction.bind(null, coacheeId, e.id)}><button className="btn ghost sm">Remove</button></form>
                    </div></li>))}</ul>
              )}
              {items.length > 4 ? <p className="note">{items.length - 4} earlier</p> : null}
              <details className="ins-add"><summary><span className="btn ghost">+ Record</span></summary>
                <form action={addEvidenceAction.bind(null, coacheeId)} className="stack" style={{ marginTop: 10 }}>
                  <input type="hidden" name="kind" value={l.kind} />
                  <label className="f">How did it go?<select name="result" defaultValue="mixed">{(Object.keys(RESULT) as Result[]).map((r) => <option key={r} value={r}>{RESULT[r].label}</option>)}</select></label>
                  <label className="f">What happened<textarea name="note" rows={3} maxLength={600} required placeholder={l.eg} /></label>
                  <label className="f">Source (optional)<input name="source" maxLength={80} placeholder="Session 4, a check-in, a call with her manager" /></label>
                  <label className="f">Date<input type="date" name="on" /></label>
                  <div className="row"><button className="btn">Save</button></div>
                </form></details>
            </div>
          );
        })}
      </div>
    </div>
  );
}
