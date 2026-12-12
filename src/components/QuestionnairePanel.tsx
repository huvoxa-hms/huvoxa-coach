import { QUESTIONNAIRES, getQuestionnaire } from "@/lib/questionnaires/defs";
import type { CompletedResponse } from "@/lib/questionnaires/service";
import { assignActivityAction, assignQuestionnaireAction, cancelQuestionnaireAction } from "@/app/actions/phase2";
import { guideFor, suggestActivities } from "@/lib/questionnaires/guide";
import { GapBars, Lines, Radar, ScaleBars } from "@/components/charts";

const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

function Result({ r, all, coacheeId }: { r: CompletedResponse; all: CompletedResponse[]; coacheeId: string }) {
  const def = getQuestionnaire(r.questionnaireId);
  if (!def) return null;
  const sameKind = all.filter((x) => x.questionnaireId === r.questionnaireId).sort((a, b) => +a.completedAt - +b.completedAt);
  const s = r.scores;
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div className="row" style={{ justifyContent: "space-between" }}><strong>{def.name}</strong><span className="note">Completed {fmt(r.completedAt)}</span></div>
      {(() => {
        // "In plain words": the finding and a question to open with, so a graph never has to speak for itself.
        let line = "", ask = "";
        if (def.kind === "wheel" && s.areas?.length) { const lo = [...s.areas].sort((a, b) => a.satisfaction - b.satisfaction)[0]!; const hi = [...s.areas].sort((a, b) => b.satisfaction - a.satisfaction)[0]!; line = `Happiest with ${hi.name} (${hi.satisfaction}/10). Least happy with ${lo.name} (${lo.satisfaction}/10).`; ask = `What would one point higher look like in ${lo.name}?`; }
        else if (def.kind === "needs" && s.domains?.length) { const d = s.domains.find((x) => x.id === (s.priorities ?? [])[0]); if (d) { line = `The biggest gap is ${d.name}: it matters ${d.importance}/10 and feels ${d.satisfaction}/10 today.`; ask = d.starter ?? `What would change in ${d.name} if it were a 10?`; } else line = "No area shows a real gap."; }
        else if (s.scales?.length) { const sorted = [...s.scales].sort((a, b) => b.score - a.score); const hi = sorted[0]!, lo = sorted[sorted.length - 1]!; line = `Strongest: ${hi.name} (${Math.round(hi.score)}). Lowest: ${lo.name} (${Math.round(lo.score)}).`; ask = lo.starter ?? hi.starter ?? ""; }
        return line ? <div className="say"><span>In plain words</span><p>{line}</p>{ask ? <p className="ask">Open with: &ldquo;{ask}&rdquo;</p> : null}</div> : null;
      })()}
      {def.kind === "wheel" && s.areas ? (
        <div className="grid" style={{ marginTop: 10 }}>
          <Radar points={s.areas.map((a) => ({ label: a.name, a: a.satisfaction }))} aName="Satisfaction" />
          <div>
            <h3 style={{ margin: "0 0 4px" }}>Lowest areas</h3>
            <ol style={{ margin: 0, paddingLeft: 20 }}>{[...s.areas].sort((a, b) => a.satisfaction - b.satisfaction).slice(0, 3).map((a) => <li key={a.id}>{a.name} <span className="note">{a.satisfaction} of 10</span></li>)}</ol>
            <p className="note">Ask: which of these matters most to you right now, and what would one point higher look like?</p>
            {sameKind.length > 1 ? <Lines labels={sameKind.map((x) => fmt(x.completedAt))} max={10} series={[{ name: "Average satisfaction", values: sameKind.map((x) => Math.round(((x.scores.areas ?? []).reduce((t, a) => t + a.satisfaction, 0) / Math.max(1, (x.scores.areas ?? []).length)) * 10) / 10) }]} /> : null}
          </div>
        </div>
      ) : def.kind === "needs" && s.domains ? (
        <>
          <div className="grid" style={{ marginTop: 10 }}>
            <Radar points={s.domains.map((d) => ({ label: d.name, a: d.satisfaction, b: d.importance }))} />
            <GapBars rows={s.domains.map((d) => ({ label: d.name, importance: d.importance, satisfaction: d.satisfaction, highlight: s.priorities?.includes(d.id) }))} />
          </div>
          <h3 style={{ margin: "14px 0 4px" }}>Where coaching may help (by size of gap)</h3>
          <ol style={{ margin: 0, paddingLeft: 20 }}>
            {(s.priorities ?? []).map((id) => { const d = s.domains!.find((x) => x.id === id)!; return <li key={id}><strong>{d.name}</strong> <span className="note">importance {d.importance}, satisfaction {d.satisfaction}</span>{d.starter ? <div className="note">{d.starter}</div> : null}</li>; })}
            {!(s.priorities ?? []).length ? <li className="note">No area shows a gap. Ask what is working and what comes next.</li> : null}
          </ol>
          {s.domains.filter((d) => d.starter && !s.priorities?.includes(d.id)).length ? (
            <details style={{ marginTop: 8 }}><summary className="note">More conversation starters</summary>
              <ul className="clean">{s.domains.filter((d) => d.starter && !s.priorities?.includes(d.id)).map((d) => <li key={d.id}><strong>{d.name}:</strong> {d.starter}</li>)}</ul>
            </details>
          ) : null}
          {s.scales[0] ? <p style={{ margin: "10px 0 0" }}><span className={`pill ${s.scales[0].band === "higher" ? "ok" : s.scales[0].band === "lower" ? "warn" : ""}`}>Readiness: {s.scales[0].band}</span> {s.scales[0].starter ? <span className="note">{s.scales[0].starter}</span> : null}</p> : null}
        </>
      ) : (
        <>
          <ScaleBars rows={s.scales.map((x) => { const sc = def.kind === "likert" ? def.scales.find((d) => d.id === x.id) : undefined; return { label: x.name, score: x.score, low: sc?.low ?? "", high: sc?.high ?? "" }; })} />
          <ul className="clean">{s.scales.filter((x) => x.starter).map((x) => <li key={x.id} className="note"><strong>{x.name}:</strong> {x.starter}</li>)}</ul>
        </>
      )}
      {sameKind.length > 1 && def.kind !== "wheel" ? (
        <div style={{ marginTop: 12 }}>
          <h3 style={{ margin: "0 0 4px" }}>Over time</h3>
          <Lines labels={sameKind.map((x) => fmt(x.completedAt))} max={def.kind === "needs" ? 10 : 100}
            series={def.kind === "needs"
              ? [{ name: "Average satisfaction", values: sameKind.map((x) => Math.round((x.scores.domains ?? []).reduce((t, d) => t + d.satisfaction, 0) / Math.max(1, (x.scores.domains ?? []).length) * 10) / 10) }, { name: "Average gap", values: sameKind.map((x) => Math.max(0, Math.round((x.scores.domains ?? []).reduce((t, d) => t + d.gap, 0) / Math.max(1, (x.scores.domains ?? []).length) * 10) / 10)), dashed: true }]
              : s.scales.slice(0, 4).map((sc) => ({ name: sc.name, values: sameKind.map((x) => x.scores.scales.find((y) => y.id === sc.id)?.score ?? null) }))} />
        </div>
      ) : null}
      {Object.keys(r.text).length && def ? (
        <details style={{ marginTop: 10 }} open={def.kind === "needs"}><summary className="note">In their words</summary>
          {(def.open ?? []).filter((q) => r.text[q.id]).map((q) => <p key={q.id} style={{ margin: "8px 0" }}><span className="note">{q.text}</span><br />{r.text[q.id]}</p>)}
        </details>
      ) : null}
      {(() => { const sug = suggestActivities(def, s as never); const g = guideFor(def.id); return (<>
        {sug.length ? (
          <div style={{ marginTop: 14 }}><h3 style={{ margin: "0 0 6px" }}>What to do with this result</h3>
            {sug.map((x) => (
              <div key={x.activityId} className="insight"><div className="ico">→</div><div style={{ flex: 1 }}><b>{x.title}</b><div className="why">{x.because}</div></div>
                <form action={assignActivityAction.bind(null, coacheeId)}><input type="hidden" name="activity" value={x.activityId} /><input type="hidden" name="days" value="7" /><button className="btn ghost">Give to coachee</button></form></div>
            ))}
          </div>
        ) : null}
        {g ? <p className="note" style={{ margin: "10px 0 0" }}><strong>How to use it:</strong> {g.use} <strong>Where it goes:</strong> {g.links}</p> : null}
      </>); })()}
      <p className="note" style={{ margin: "10px 0 0" }}>{def.caveat}</p>
    </div>
  );
}

/** Completed questionnaire results only. Sending a questionnaire now lives in the Insights hub cards. */
export default function QuestionnairePanel({ coacheeId, data }: { coacheeId: string; data: { open: { id: string; questionnaireId: string }[]; done: CompletedResponse[] } }) {
  return (
    <section id="questionnaires">
      <h2 style={{ marginTop: 6 }}>Results in</h2>
      {data.done.length ? [...data.done].sort((a, b) => +b.completedAt - +a.completedAt).map((r, i) => (
        <details key={r.id} className="ins-res" open={i === 0}>
          <summary><b>{getQuestionnaire(r.questionnaireId)?.name ?? "Questionnaire"}</b><span className="note">{fmt(r.completedAt)}</span></summary>
          <Result r={r} all={data.done} coacheeId={coacheeId} />
        </details>)) : <p className="note">Nothing back yet. Send one below; the result appears here with a chart and what to do next.</p>}
    </section>
  );
}
