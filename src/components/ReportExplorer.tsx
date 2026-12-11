"use client";
import { useMemo, useState } from "react";
import CoachingReportView from "@/components/CoachingReportView";
import { buildCoachingReport, exampleScores } from "@/lib/assessments/report-template";
import { THEMES, SCALE_MAP, parseLink } from "@/lib/assessments/model-map";
import { COACHING_MODELS } from "@/lib/model/coaching-models";
import { CATALOGUE } from "@/lib/assessments/catalogue";
import { getAssessment } from "@/lib/assessments/registry";
import { SCALE_NOTES } from "@/lib/assessments/scale-notes";

const POL: Record<string, string> = { "+": "strength", "!": "watch-out", "~": "preference" };

/** Interactive report: choose the assessment and the model, move the scores, and watch the report regroup. */
export default function ReportExplorer({ assessments }: { assessments: { id: string; name: string }[] }) {
  const [a, setA] = useState(assessments[0]!.id);
  const [m, setM] = useState("huvoxa");
  const [scores, setScores] = useState<Record<string, number>>(() => exampleScores(assessments[0]!.id));
  const [tab, setTab] = useState<"report" | "competencies">("report");
  const plugin = getAssessment(a)!;
  const item = CATALOGUE.find((c) => c.id === a)!;

  const pick = (id: string) => { setA(id); setScores(exampleScores(id)); };
  const report = useMemo(() => buildCoachingReport({ assessmentId: a, modelId: m, coachee: "Sample coachee", scores }), [a, m, scores]);
  const pdfHref = `/api/assessments/template?a=${encodeURIComponent(a)}&m=${encodeURIComponent(m)}&s=${encodeURIComponent(Object.entries(scores).map(([k, v]) => `${k}:${v}`).join(","))}`;

  return (
    <div>
      <div className="panel">
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
          <label>Assessment<br /><select value={a} onChange={(e) => pick(e.target.value)}>{assessments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
          <a className="btn" href={pdfHref}>Download PDF</a>
          <button type="button" className="btn ghost" onClick={() => setScores(exampleScores(a))}>Reset sample scores</button>
        </div>
        <p className="note" style={{ marginTop: 14, marginBottom: 6 }}>Coaching model</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }} role="tablist" aria-label="Coaching model">
          {COACHING_MODELS.map((x) => (
            <button key={x.id} type="button" role="tab" aria-selected={m === x.id} className={m === x.id ? "btn" : "btn ghost"} onClick={() => setM(x.id)}>{x.name}</button>
          ))}
        </div>
        <p className="note">{COACHING_MODELS.find((x) => x.id === m)!.summary} The four layers stay underneath whichever you choose.</p>
      </div>

      <div className="panel">
        <h2>Try the scores</h2>
        <p className="note">Move a score and the report below changes. {item.measures}</p>
        {plugin.scales.map((s) => (
          <label key={s.id} style={{ display: "grid", gridTemplateColumns: "minmax(120px,220px) 1fr 40px", gap: 10, alignItems: "center", margin: "6px 0" }}>
            <span>{s.name}</span>
            <input type="range" min={s.min} max={s.max} step={1} value={scores[s.name] ?? s.min} onChange={(e) => setScores({ ...scores, [s.name]: Number(e.target.value) })} />
            <b style={{ textAlign: "end" }}>{scores[s.name] ?? "-"}</b>
          </label>
        ))}
      </div>

      <div style={{ display: "flex", gap: 8, margin: "4px 0 14px" }} role="tablist">
        <button type="button" role="tab" aria-selected={tab === "report"} className={tab === "report" ? "btn" : "btn ghost"} onClick={() => setTab("report")}>The report</button>
        <button type="button" role="tab" aria-selected={tab === "competencies"} className={tab === "competencies" ? "btn" : "btn ghost"} onClick={() => setTab("competencies")}>What the scales and competencies mean</button>
      </div>

      {tab === "report" ? <CoachingReportView report={report} /> : (
        <div>
          <div className="panel">
            <h2>The scales in {item.name}</h2>
            <p className="note">What each one looks at, and the common competencies it feeds. A high score means a strength, a watch-out or just a preference, as shown.</p>
            {plugin.scales.map((s) => (
              <div key={s.id} style={{ margin: "12px 0" }}>
                <b>{s.name}</b>
                <p style={{ margin: "2px 0" }}>{SCALE_NOTES[a]?.[s.name]}</p>
                <p className="note" style={{ margin: 0 }}>{(SCALE_MAP[a]?.[s.name] ?? []).map((l) => { const p = parseLink(l); return `${THEMES.find((t) => t.id === p.theme)!.label} (${POL[p.polarity]})`; }).join(" · ")}</p>
              </div>
            ))}
          </div>
          <div className="panel">
            <h2>The common competencies</h2>
            <p className="note">Every assessment is translated into these, so results from different tools can be read side by side and placed in the model.</p>
            {THEMES.map((t) => (
              <div key={t.id} style={{ margin: "12px 0" }}>
                <b>{t.label}</b> <span className="note">({t.layers.join(", ")})</span>
                <p style={{ margin: "2px 0" }}>{t.meaning}</p>
                <p className="note" style={{ margin: 0 }}>In {COACHING_MODELS.find((x) => x.id === m)!.name}: {m === "huvoxa" ? t.layers.join(", ") : (t.stages[m] ?? []).join(", ") || "matched by layer"}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
