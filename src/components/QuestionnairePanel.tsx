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

export default function QuestionnairePanel({ coacheeId, data }: { coacheeId: string; data: { open: { id: string; questionnaireId: string }[]; done: CompletedResponse[] } }) {
  return (
    <div className="panel" id="questionnaires">
      <h2>Questionnaires</h2>
      <p className="lead">Each questionnaire below says what it measures, what the result looks like and what to do with it. Start with the needs analysis. Results appear underneath as charts, with conversation starters and suggested activities you can give to the coachee in one click.</p>
      <div className="grid" style={{ margin: "14px 0" }}>
        {QUESTIONNAIRES.map((q) => { const g = guideFor(q.id); return (
          <div key={q.id} className="card">
            <div className="row" style={{ justifyContent: "space-between" }}><h3>{q.name}</h3><span className="note">~{q.minutes} min</span></div>
            <p className="note" style={{ margin: "2px 0 8px" }}>{g?.when ?? q.short}</p>
            <details><summary className="note">What it measures and how to use it</summary>
              {g ? <div style={{ fontSize: 14, marginTop: 6 }}><p><b>Measures:</b> {g.measures}</p><p><b>Result looks like:</b> {g.looks}</p><p><b>Use it to:</b> {g.use}</p><p><b>Links to:</b> {g.links}</p></div> : <p className="note">{q.purpose}</p>}
            </details>
            <form action={assignQuestionnaireAction.bind(null, coacheeId)} style={{ marginTop: 8 }}><input type="hidden" name="questionnaire" value={q.id} /><button className="btn ghost">Ask coachee to complete</button></form>
          </div>); })}
      </div>
      {data.open.length ? <ul className="clean">{data.open.map((o) => <li key={o.id}>Waiting for coachee: <strong>{getQuestionnaire(o.questionnaireId)?.name}</strong> <form action={cancelQuestionnaireAction.bind(null, coacheeId, o.id)} style={{ display: "inline" }}><button className="btn ghost">Cancel</button></form></li>)}</ul> : null}
      {data.done.map((r) => <Result key={r.id} r={r} all={data.done} coacheeId={coacheeId} />)}
      {!data.done.length && !data.open.length ? <p className="note">Nothing asked yet.</p> : null}
    </div>
  );
}
