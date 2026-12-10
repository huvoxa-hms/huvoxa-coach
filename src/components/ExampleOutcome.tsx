import { GapBars, Radar, ScaleBars } from "./charts";
import type { Example } from "@/lib/assessments/catalogue";

/** A sample result for a tool, drawn the way a real result will be drawn. Invented numbers, labelled as an example. */
export default function ExampleOutcome({ ex }: { ex: Example }) {
  const max = ex.max ?? 100;
  return (
    <div className="example">
      <span className="ribbon">Example result · invented sample, not a real person</span>
      <div className="exchart">
        {ex.chart === "radar" ? <Radar points={ex.rows.map((r) => ({ label: r.label, a: r.score }))} max={max} aName="Satisfaction" size={320} />
          : ex.chart === "gap" ? <GapBars rows={ex.rows.map((r, i) => ({ label: r.label, satisfaction: r.score, importance: ex.rows2?.[i]?.score ?? 0 }))} />
          : ex.chart === "pairs" ? (
            <div>
              {ex.rows.map((r, i) => (
                <div key={r.label} style={{ margin: "10px 0" }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{r.label}</div>
                  <div className="pairbar"><span style={{ width: `${r.score}%`, background: "var(--accent)" }} /><em>Self {r.score}</em></div>
                  <div className="pairbar"><span style={{ width: `${ex.rows2?.[i]?.score ?? 0}%`, background: "#e8913a" }} /><em>Others {ex.rows2?.[i]?.score ?? 0}</em></div>
                </div>
              ))}
            </div>
          ) : <ScaleBars max={max} rows={ex.rows.map((r) => ({ label: r.label, score: r.score, low: "", high: "" }))} />}
      </div>
      <div className="exread"><b>How to read it</b><p>{ex.reading}</p>
        <b>Questions it opens</b><ul>{ex.ask.map((q) => <li key={q}>{q}</li>)}</ul></div>
    </div>
  );
}
