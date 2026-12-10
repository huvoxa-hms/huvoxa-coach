import type { Example } from "@/lib/assessments/catalogue";

/** Draws the example result for a questionnaire or assessment: bars, a radar, importance against satisfaction, or self against others. Sample data only. */
export default function ExampleChart({ ex, tint }: { ex: Example; tint: string }) {
  const max = ex.max ?? 100;
  if (ex.chart === "radar") {
    const n = ex.rows.length, cx = 150, cy = 150, R = 105;
    const pt = (i: number, v: number) => { const a = (Math.PI * 2 * i) / n - Math.PI / 2; const r = (R * v) / max; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const; };
    const poly = ex.rows.map((r, i) => pt(i, r.score).join(",")).join(" ");
    return (
      <svg viewBox="0 0 300 300" role="img" aria-label="Radar chart of example scores" style={{ width: "100%", maxWidth: 340 }}>
        {[0.25, 0.5, 0.75, 1].map((k) => <polygon key={k} points={ex.rows.map((_, i) => pt(i, max * k).join(",")).join(" ")} fill="none" stroke="rgba(255,255,255,.12)" />)}
        {ex.rows.map((_, i) => { const [x, y] = pt(i, max); return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(255,255,255,.08)" />; })}
        <polygon points={poly} fill={tint} fillOpacity=".28" stroke={tint} strokeWidth="2" className="mk-draw" />
        {ex.rows.map((r, i) => { const [x, y] = pt(i, max * 1.2); const [px, py] = pt(i, r.score); return <g key={r.label}><circle cx={px} cy={py} r="3.5" fill={tint} /><text x={x} y={y} fontSize="10.5" fill="#c5d2df" textAnchor="middle" dominantBaseline="middle">{r.label}</text></g>; })}
      </svg>
    );
  }
  const two = ex.rows2 && (ex.chart === "gap" || ex.chart === "pairs");
  return (
    <div style={{ display: "grid", gap: 12, width: "100%" }} role="img" aria-label="Bar chart of example scores">
      {ex.rows.map((r, i) => {
        const o = ex.rows2?.[i];
        return (
          <div key={r.label}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, color: "#c5d2df", marginBottom: 4 }}><span>{r.label}</span><span style={{ color: tint, fontWeight: 600 }}>{r.score}</span></div>
            <div className="mk-bar"><i style={{ width: `${(r.score / max) * 100}%`, background: tint }} /></div>
            {two && o ? <div className="mk-bar" style={{ marginTop: 4 }}><i style={{ width: `${(o.score / max) * 100}%`, background: "rgba(255,255,255,.35)" }} /></div> : null}
          </div>
        );
      })}
      {two ? <div style={{ fontSize: 12.5, color: "#93a1b3", display: "flex", gap: 14 }}><span><b style={{ color: tint }}>■</b> {ex.chart === "gap" ? "Satisfaction" : "Self"}</span><span>■ {ex.chart === "gap" ? "Importance" : "Others"}</span></div> : null}
    </div>
  );
}
