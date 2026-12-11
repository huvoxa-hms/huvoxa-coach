import type { CoachingReport, ScaleReading } from "@/lib/assessments/report-template";

const POL: Record<string, string> = { "+": "strength", "!": "watch-out", "~": "preference" };
const BAND: Record<string, string> = { high: "upper range", mid: "middle", low: "lower range", none: "not entered" };

function Row({ r }: { r: ScaleReading }) {
  return (
    <li style={{ margin: "10px 0" }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(120px,220px) 1fr 70px", gap: 10, alignItems: "center" }}>
        <b>{r.scale}</b>
        <div className="bar"><i style={{ width: `${r.pct ?? 0}%` }} /></div>
        <span className="note" style={{ textAlign: "end" }}>{r.score ?? "–"}</span>
      </div>
      <p className="note" style={{ margin: "2px 0 0" }}>{BAND[r.band]} · {r.themeLabel} · high means {POL[r.polarity]}</p>
      <p style={{ margin: "2px 0 0" }}>{r.question}</p>
    </li>
  );
}

/** Renders the report template. Same order for every assessment and model (see REPORT_FLOW). */
export default function CoachingReportView({ report: r }: { report: CoachingReport }) {
  return (
    <div className="cr">
      <div className="panel">
        <p className="note">{r.assessment.by} · {r.assessment.category}</p>
        <h2>{r.assessment.name}: coaching report</h2>
        <p className="note">For {r.coachee} · {r.date} · {r.model.name} on the four layers</p>
        <p>{r.assessment.measures}</p>
        <p className="note">{r.evidence.note}</p>
      </div>

      <div className="panel">
        <h2>1. Results at a glance</h2>
        <ul style={{ listStyle: "none", padding: 0 }}>
          {r.glance.map((g) => (
            <li key={g.scale} style={{ display: "grid", gridTemplateColumns: "minmax(120px,220px) 1fr 90px", gap: 10, alignItems: "center", margin: "6px 0" }}>
              <span>{g.scale}</span><div className="bar"><i style={{ width: `${g.pct ?? 0}%` }} /></div><span className="note" style={{ textAlign: "end" }}>{g.score ?? "–"} · {BAND[g.band]}</span>
            </li>
          ))}
        </ul>
        {r.evidence.statements.map((s) => <p key={s.scale}>{s.text} <span className="note">({s.scale}, {s.score})</span></p>)}
      </div>

      <div className="panel">
        <h2>2. Foundation: the four layers</h2>
        <p className="note">Always here, whichever model you use.</p>
        {r.foundation.map((f) => (
          <section key={f.layer} style={{ marginTop: 16 }}>
            <h3>{f.label}</h3>
            <p>{f.purpose} {f.useOfThisTool}</p>
            {f.emptyNote ? <p className="note">{f.emptyNote}</p> : <ul style={{ listStyle: "none", padding: 0 }}>{f.scales.map((s) => <Row key={s.scale + s.theme} r={s} />)}</ul>}
            {r.patterns.filter((p) => p.layer === f.layer).map((p) => <p key={p.id}><b>{p.title}.</b> {p.why} <i>{p.question}</i></p>)}
            <p className="note">Checkpoints: {f.checkpoints.join(", ")}</p>
          </section>
        ))}
      </div>

      {r.lens ? (
        <div className="panel">
          <h2>3. Through {r.model.name}</h2>
          <p className="note">{r.model.summary}</p>
          {r.lens.map((st) => (
            <section key={st.stageId} style={{ marginTop: 16 }}>
              <h3>{st.label} <span className="note">({st.layer})</span></h3>
              <p>{st.purpose}</p>
              {st.scales.length ? <ul style={{ listStyle: "none", padding: 0 }}>{st.scales.map((s) => <Row key={s.scale + s.theme} r={s} />)}</ul> : <p className="note">No scale of this assessment lands here. Use the model&apos;s own questions.</p>}
              {st.moreCount ? <p className="note">And {st.moreCount} more in the table of results above.</p> : null}
              <p className="note">Ask: {st.prompts.join(" · ")}</p>
            </section>
          ))}
        </div>
      ) : null}

      {r.gaps.length ? (
        <div className="panel">
          <h2>Pairs to compare</h2>
          <ul>{r.gaps.map((g) => <li key={g.a}>{g.a} {g.difference > 0 ? "is above" : g.difference < 0 ? "is below" : "matches"} {g.b}{g.difference ? ` by ${Math.abs(g.difference)} points` : ""}. {g.note}</li>)}</ul>
        </div>
      ) : null}

      <div className="panel">
        <h2>4. Where to start</h2>
        {r.focus.length ? <ol>{r.focus.map((f) => <li key={f.title}><b>{f.title}</b>. {f.why} <br />{f.question}</li>)}</ol> : <p className="note">Nothing stands out yet. Start with the highest and lowest scores the coachee recognises.</p>}
      </div>

      <div className="panel">
        <h2>5. Plan</h2>
        <p className="note">{r.plan.title}</p>
        <p>{r.plan.prompts.join(" ")}</p>
        <ul>{r.plan.fields.map((f) => <li key={f}>{f}: ______________________</li>)}</ul>
      </div>

      <div className="panel">
        <h2>6. Coach notes</h2>
        <ul>{r.coachNotes.map((n) => <li key={n}>{n}</li>)}</ul>
      </div>
    </div>
  );
}
