import { QUESTIONNAIRES, getQuestionnaire } from "@/lib/questionnaires/defs";
import type { CompletedResponse } from "@/lib/questionnaires/service";
import { assignQuestionnaireAction, cancelQuestionnaireAction } from "@/app/actions/phase2";
import { GapBars, Lines, Radar, ScaleBars } from "@/components/charts";

const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

function Result({ r, all }: { r: CompletedResponse; all: CompletedResponse[] }) {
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
      <p className="note" style={{ margin: "10px 0 0" }}>{def.caveat}</p>
    </div>
  );
}

export default function QuestionnairePanel({ coacheeId, data }: { coacheeId: string; data: { open: { id: string; questionnaireId: string }[]; done: CompletedResponse[] } }) {
  return (
    <div className="panel" id="questionnaires">
      <h2>Questionnaires</h2>
      <p className="lead">Ask the coachee to answer a short questionnaire on their own page before a session. Start with the needs analysis. Results appear here as charts, with questions to open the conversation.</p>
      <form action={assignQuestionnaireAction.bind(null, coacheeId)} className="row">
        <select name="questionnaire" aria-label="Questionnaire">
          {QUESTIONNAIRES.map((q) => <option key={q.id} value={q.id}>{q.name} (~{q.minutes} min)</option>)}
        </select>
        <button className="btn">Ask coachee to complete</button>
      </form>
      <p className="note">{QUESTIONNAIRES.map((q) => `${q.name}: ${q.short}`).join(" · ")}</p>
      {data.open.length ? <ul className="clean">{data.open.map((o) => <li key={o.id}>Waiting for coachee: <strong>{getQuestionnaire(o.questionnaireId)?.name}</strong> <form action={cancelQuestionnaireAction.bind(null, coacheeId, o.id)} style={{ display: "inline" }}><button className="btn ghost">Cancel</button></form></li>)}</ul> : null}
      {data.done.map((r) => <Result key={r.id} r={r} all={data.done} />)}
      {!data.done.length && !data.open.length ? <p className="note">Nothing asked yet.</p> : null}
    </div>
  );
}
