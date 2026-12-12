/** Small, dependency-free SVG charts. They render on the server and carry text alternatives. */
const INK = "var(--accent)";
const MUTE = "var(--mute)";
const LINE = "var(--line)";

export type RadarPoint = { label: string; a: number; b?: number };

/** Radar (wheel) with up to two series on a 0..max scale. a = main, b = comparison. */
export function Radar({ points, max = 10, aName = "Satisfaction", bName = "Importance", size = 340 }: { points: RadarPoint[]; max?: number; aName?: string; bName?: string; size?: number }) {
  const n = points.length;
  if (n < 3) return null;
  const c = size / 2, r = size / 2 - 62;
  const pt = (i: number, v: number) => { const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n; const rr = (v / max) * r; return [c + rr * Math.cos(ang), c + rr * Math.sin(ang)] as const; };
  const poly = (get: (p: RadarPoint) => number) => points.map((p, i) => pt(i, get(p)).join(",")).join(" ");
  const hasB = points.some((p) => p.b != null);
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox={`-90 0 ${size + 180} ${size}`} role="img" aria-label={`${aName}${hasB ? ` and ${bName}` : ""} by area: ${points.map((p) => `${p.label} ${p.a}${p.b != null ? ` of ${p.b}` : ""}`).join(", ")}`} style={{ width: "100%", maxWidth: size + 180, display: "block", margin: "0 auto", overflow: "visible" }}>
        {[0.25, 0.5, 0.75, 1].map((f) => <polygon key={f} points={points.map((_, i) => pt(i, max * f).join(",")).join(" ")} fill="none" stroke={LINE} strokeWidth={1} />)}
        {points.map((_, i) => { const [x, y] = pt(i, max); return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke={LINE} strokeWidth={1} />; })}
        {hasB ? <polygon points={poly((p) => p.b ?? 0)} fill="none" stroke={MUTE} strokeWidth={1.5} strokeDasharray="5 4" /> : null}
        <polygon points={poly((p) => p.a)} fill={INK} fillOpacity={0.14} stroke={INK} strokeWidth={2} />
        {points.map((p, i) => { const [x, y] = pt(i, p.a); return <circle key={i} cx={x} cy={y} r={3.5} fill={INK} />; })}
        {points.map((p, i) => {
          const [x, y] = pt(i, max * 1.2);
          const anchor = x < c - 8 ? "end" : x > c + 8 ? "start" : "middle";
          const words = p.label.split(" ");
          const half = Math.ceil(words.length / 2);
          const lines = words.length > 1 ? [words.slice(0, half).join(" "), words.slice(half).join(" ")] : [p.label];
          return <text key={i} x={x} y={y - (lines.length - 1) * 6} textAnchor={anchor} fontSize={11} fill="currentColor">{lines.map((l, k) => <tspan key={k} x={x} dy={k === 0 ? 0 : 13}>{l}</tspan>)}</text>;
        })}
      </svg>
      <figcaption className="note" style={{ textAlign: "center" }}>
        <span style={{ color: INK }}>━</span> {aName}{hasB ? <> &nbsp; <span style={{ color: MUTE }}>╌</span> {bName}</> : null}
      </figcaption>
    </figure>
  );
}

export type GapRow = { label: string; importance: number; satisfaction: number; highlight?: boolean };

/** One row per area: a bar for satisfaction against a tick for importance. The gap is what to talk about. */
export function GapBars({ rows }: { rows: GapRow[] }) {
  const sorted = [...rows].sort((a, b) => b.importance - b.satisfaction - (a.importance - a.satisfaction));
  return (
    <div role="img" aria-label={`Importance against satisfaction: ${sorted.map((r) => `${r.label} importance ${r.importance}, satisfaction ${r.satisfaction}`).join("; ")}`}>
      {sorted.map((r) => {
        const gap = r.importance - r.satisfaction;
        return (
          <div key={r.label} style={{ display: "grid", gridTemplateColumns: "minmax(110px, 38%) 1fr 54px", gap: 10, alignItems: "center", margin: "7px 0" }}>
            <span style={{ fontSize: 13, fontWeight: r.highlight ? 600 : 400 }}>{r.label}</span>
            <span style={{ position: "relative", height: 14, background: "var(--soft)", borderRadius: 7, display: "block" }}>
              <span style={{ position: "absolute", inset: "0 auto 0 0", width: `${r.satisfaction * 10}%`, background: gap >= 2 && r.importance >= 6 ? "var(--warn)" : INK, borderRadius: 7, opacity: 0.85 }} />
              <span style={{ position: "absolute", top: -3, bottom: -3, left: `calc(${r.importance * 10}% - 1px)`, width: 2, background: "currentColor" }} />
            </span>
            <span className="note" style={{ textAlign: "right" }}>{gap > 0 ? `gap ${gap}` : "met"}</span>
          </div>
        );
      })}
      <p className="note" style={{ margin: "6px 0 0" }}>Bar = satisfaction now. Black tick = how important it is. Amber = important and under-served.</p>
    </div>
  );
}

export type Series = { name: string; values: (number | null)[]; dashed?: boolean };

/** Line chart over time, shared 0..max y-axis, categorical x labels. */
export function Lines({ labels, series, max = 100, height = 190, unit = "" }: { labels: string[]; series: Series[]; max?: number; height?: number; unit?: string }) {
  const W = 560, padL = 34, padR = 12, padT = 12, padB = 28;
  const iw = W - padL - padR, ih = height - padT - padB;
  const x = (i: number) => padL + (labels.length === 1 ? iw / 2 : (i * iw) / (labels.length - 1));
  const y = (v: number) => padT + ih - (v / max) * ih;
  const shades = [INK, MUTE, "var(--warn)", "var(--ok)"];
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={`Trend over ${labels.join(", ")}: ${series.map((s) => `${s.name} ${s.values.map((v) => v ?? "none").join(", ")}`).join("; ")}`} style={{ width: "100%", display: "block" }}>
        {[0, 0.5, 1].map((f) => <g key={f}><line x1={padL} x2={W - padR} y1={y(max * f)} y2={y(max * f)} stroke={LINE} /><text x={padL - 6} y={y(max * f) + 4} textAnchor="end" fontSize={10} fill={MUTE}>{Math.round(max * f)}{unit}</text></g>)}
        {labels.map((l, i) => <text key={i} x={x(i)} y={height - 8} textAnchor="middle" fontSize={10} fill={MUTE}>{l}</text>)}
        {series.map((s, si) => {
          const col = shades[si % shades.length];
          const pts = s.values.map((v, i) => (v == null ? null : ([x(i), y(v)] as const)));
          const path = pts.filter(Boolean).map((p, i) => `${i ? "L" : "M"}${p![0]},${p![1]}`).join(" ");
          return <g key={s.name}><path d={path} fill="none" stroke={col} strokeWidth={2} strokeDasharray={s.dashed ? "5 4" : undefined} />{pts.map((p, i) => (p ? <circle key={i} cx={p[0]} cy={p[1]} r={3.5} fill={col} /> : null))}</g>;
        })}
      </svg>
      {series.length > 1 ? <figcaption className="note">{series.map((s, i) => <span key={s.name} style={{ marginRight: 14 }}><span style={{ color: shades[i % shades.length] }}>●</span> {s.name}</span>)}</figcaption> : null}
    </figure>
  );
}

/** Horizontal 0..100 bars with a faint middle band, for the working-style type questionnaires. */
export function ScaleBars({ rows, max = 100 }: { rows: { label: string; score: number; low: string; high: string }[]; max?: number }) {
  return (
    <div>
      {rows.map((r) => (
        <div key={r.label} style={{ margin: "10px 0" }} role="img" aria-label={`${r.label}: ${r.score} out of ${max}`}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}><strong>{r.label}</strong><span className="note">{r.score}</span></div>
          <div style={{ position: "relative", height: 10, background: "var(--soft)", borderRadius: 5, marginTop: 4 }}>
            <span style={{ position: "absolute", left: "40%", width: "20%", top: 0, bottom: 0, background: LINE, opacity: 0.6 }} />
            <span style={{ position: "absolute", top: -3, left: `calc(${Math.min(100, Math.max(0, (r.score / max) * 100))}% - 8px)`, width: 16, height: 16, borderRadius: 8, background: INK }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: MUTE, marginTop: 3 }}><span>{r.low}</span><span style={{ textAlign: "right" }}>{r.high}</span></div>
        </div>
      ))}
    </div>
  );
}

export type MatrixPoint = { label: string; self: number; others: number; status: "blind" | "acknowledged" | "selfCritical" | "none" };
const MCOL = { blind: "#B42318", acknowledged: "#B54708", selfCritical: "#4F46B5", none: "#4B6B57" } as const;

/** Self (HDS percentile, vertical) against observers (mean 1-5, horizontal). Dashed lines are the risk thresholds. */
export function RiskMatrix({ points }: { points: MatrixPoint[] }) {
  const W = 560, H = 420, L = 50, R = 16, T = 16, B = 40;
  const x = (v: number) => L + ((v - 1) / 4) * (W - L - R);
  const y = (v: number) => T + (1 - v / 100) * (H - T - B);
  const tx = x(3.5), ty = y(65);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Self against observers: ${points.map((p) => `${p.label} self ${p.self}, others ${p.others}`).join("; ")}`} style={{ width: "100%", maxWidth: W, display: "block", margin: "0 auto" }}>
      <rect x={L} y={T} width={tx - L} height={ty - T} fill="#EEEDFB" /><rect x={tx} y={T} width={W - R - tx} height={ty - T} fill="#FEF0E1" />
      <rect x={L} y={ty} width={tx - L} height={H - B - ty} fill="#EEF4EF" /><rect x={tx} y={ty} width={W - R - tx} height={H - B - ty} fill="#FDE8E6" />
      <text x={L + 6} y={T + 14} fontSize={11} fill="#4F46B5">SELF-CRITICAL</text><text x={W - R - 6} y={T + 14} fontSize={11} textAnchor="end" fill="#B54708">ACKNOWLEDGED</text>
      <text x={L + 6} y={H - B - 8} fontSize={11} fill="#4B6B57">NO SIGNAL</text><text x={W - R - 6} y={H - B - 8} fontSize={11} textAnchor="end" fill="#B42318">BLIND SPOT</text>
      <line x1={tx} x2={tx} y1={T} y2={H - B} stroke="#667" strokeDasharray="5 4" /><line x1={L} x2={W - R} y1={ty} y2={ty} stroke="#667" strokeDasharray="5 4" />
      <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="none" stroke="#99A" />
      {[1, 2, 3, 4, 5].map((v) => <text key={v} x={x(v)} y={H - B + 16} fontSize={10} textAnchor="middle" fill="#556">{v}</text>)}
      {[0, 25, 50, 75, 100].map((v) => <text key={v} x={L - 6} y={y(v) + 3} fontSize={10} textAnchor="end" fill="#556">{v}</text>)}
      <text x={(L + W - R) / 2} y={H - 6} fontSize={11} textAnchor="middle" fill="#334">Observers: mean frequency (1 to 5)</text>
      <text x={12} y={(T + H - B) / 2} fontSize={11} textAnchor="middle" fill="#334" transform={`rotate(-90 12 ${(T + H - B) / 2})`}>HDS self percentile</text>
      {points.map((p) => (
        <g key={p.label}>
          <circle cx={x(p.others)} cy={y(p.self)} r={6} fill={MCOL[p.status]} stroke="#fff" strokeWidth={1.5} />
          <text x={x(p.others) + 9} y={y(p.self) + 4} fontSize={10.5} fill="#111">{p.label}</text>
        </g>
      ))}
    </svg>
  );
}

/** Vertical bars with a label under each. For counts over time, such as sessions per week. */
export function Bars({ data, height = 140, unit = "" }: { data: { label: string; value: number }[]; height?: number; unit?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div role="img" aria-label={`Bars: ${data.map((d) => `${d.label} ${d.value}${unit}`).join(", ")}`} style={{ display: "flex", alignItems: "flex-end", gap: 8, height: height + 34 }}>
      {data.map((d) => (
        <div key={d.label} style={{ flex: 1, textAlign: "center", fontSize: 11, color: "var(--mute)" }}>
          <div style={{ height: height * (d.value / max) || 3, minHeight: 3, borderRadius: 8, background: d.value ? "linear-gradient(180deg, var(--accent), var(--aqua))" : "var(--soft)", marginBottom: 4, position: "relative" }}>
            {d.value ? <span style={{ position: "absolute", top: -17, left: 0, right: 0, color: "var(--ink)", fontWeight: 600 }}>{d.value}</span> : null}
          </div>
          {d.label}
        </div>
      ))}
    </div>
  );
}

/** A progress ring: one number in the middle, with a caption. */
export function Ring({ value, total, label, size = 120 }: { value: number; total: number; label: string; size?: number }) {
  const r = size / 2 - 10, c = 2 * Math.PI * r, f = total > 0 ? Math.min(1, value / total) : 0;
  return (
    <figure style={{ margin: 0, textAlign: "center" }} role="img" aria-label={`${label}: ${value} of ${total}`}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--soft)" strokeWidth="10" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent)" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" style={{ font: "600 22px var(--f-head)", fill: "var(--ink)" }}>{value}/{total}</text>
      </svg>
      <figcaption className="note">{label}</figcaption>
    </figure>
  );
}

/** One bar split into labelled parts. For "where are my coachees". */
export function Segments({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((t, p) => t + p.value, 0);
  if (!total) return null;
  return (
    <div>
      <div style={{ display: "flex", height: 16, borderRadius: 8, overflow: "hidden", gap: 2 }} role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(", ")}>
        {parts.filter((p) => p.value).map((p) => <span key={p.label} style={{ flex: p.value, background: p.color }} />)}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", marginTop: 8, fontSize: 13 }}>
        {parts.map((p) => <span key={p.label}><i style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: p.color, marginInlineEnd: 6 }} />{p.label} <b>{p.value}</b></span>)}
      </div>
    </div>
  );
}
