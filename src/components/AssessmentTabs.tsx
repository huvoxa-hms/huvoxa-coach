"use client";
import { useState } from "react";
import Link from "next/link";

export type ScaleCard = { name: string; score: number; min: number; max: number; zone: "high" | "mid" | "low"; kind: string; about: string; reading: string; change: number | null };
export type ToolView = { id: string; name: string; tint: string; rounds: number; latest: string; scales: ScaleCard[]; history: { cols: string[]; rows: { name: string; vals: (number | null)[] }[] } | null };

const KIND: Record<string, { label: string; cls: string }> = { strength: { label: "Strength", cls: "ok" }, settled: { label: "Settled", cls: "ok" }, watch: { label: "Watch-out", cls: "warn" }, gap: { label: "Room to grow", cls: "warn" }, style: { label: "Style", cls: "" } };
const BAND = { high: "Stands out high", mid: "Middle", low: "Stands out low" } as const;

/** One tab per assessment. Standouts first, each with what it measures and what it tends to look like at work. The middle is folded away. */
export default function AssessmentTabs({ coacheeId, tools }: { coacheeId: string; tools: ToolView[] }) {
  const [i, setI] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const t = tools[i];
  if (!t) return null;
  const stand = t.scales.filter((s) => s.zone !== "mid").sort((a, b) => Math.abs(b.score - (b.min + b.max) / 2) / (b.max - b.min) - Math.abs(a.score - (a.min + a.max) / 2) / (a.max - a.min));
  const mid = t.scales.filter((s) => s.zone === "mid");
  const Card = ({ s }: { s: ScaleCard }) => {
    const pct = Math.round(((s.score - s.min) / (s.max - s.min)) * 100);
    const k = KIND[s.kind] ?? KIND.style!;
    const isOpen = open === s.name;
    return (
      <button type="button" className={`ax-card z-${s.zone}`} onClick={() => setOpen(isOpen ? null : s.name)} aria-expanded={isOpen}>
        <div className="ax-top"><b>{s.name}</b><span className="ax-tags">{s.zone !== "mid" ? <span className={`pill ${k.cls}`}>{s.kind === "style" ? BAND[s.zone] : k.label}</span> : null}{s.change !== null && s.change !== 0 ? <span className={`pill ${s.change > 0 ? "ok" : "warn"}`}>{s.change > 0 ? "+" : ""}{s.change}</span> : null}</span></div>
        <div className="ax-bar" aria-label={`${s.name}: ${s.score}`}><i style={{ width: `${pct}%` }} /><em style={{ insetInlineStart: `${pct}%` }}>{s.score}</em></div>
        <div className="ax-scale"><span>Low</span><span>Middle</span><span>High</span></div>
        {s.about ? <p className="ax-about">{s.about}</p> : null}
        {isOpen && s.reading ? <p className="ax-read"><b>At work, this tends to look like:</b> {s.reading}</p> : null}
        {s.reading ? <small className="ax-more">{isOpen ? "Show less" : "What does this mean at work?"}</small> : null}
      </button>
    );
  };
  return (
    <section id="results" className="ax">
      <h2 style={{ marginTop: 22 }}>Reports so far</h2>
      <div className="sub-nav" role="tablist">{tools.map((x, n) => <button key={x.id} role="tab" aria-selected={n === i} className={`sub-t${n === i ? " on" : ""}`} onClick={() => { setI(n); setOpen(null); }} style={n === i ? { borderColor: x.tint } : undefined}>{x.name}</button>)}</div>
      <div className="panel ax-panel" style={{ borderTop: `3px solid ${t.tint}` }}>
        <div className="ax-head">
          <div><h3 style={{ margin: 0 }}>{t.name}</h3><p className="note" style={{ margin: "2px 0 0" }}>{t.latest} · {t.rounds} {t.rounds === 1 ? "round" : "rounds"}</p></div>
          <Link className="btn ghost" href={`/coachees/${coacheeId}/walkthrough`}>Walk through with coachee</Link>
        </div>
        <p className="ax-how"><b>How to read this.</b> Each bar shows where the score sits between low and high. A high or low score is not good or bad on its own. It shows where to be curious. Tap a card to see what it tends to look like at work, then ask the coachee if it matches.</p>
        {stand.length ? <><h4 className="ax-h">Stands out ({stand.length})</h4><div className="ax-grid">{stand.map((s) => <Card key={s.name} s={s} />)}</div></> : <p className="note">Nothing sits at an extreme. Everything here is in the middle range.</p>}
        {mid.length ? <details className="ins-res"><summary><b>In the middle ({mid.length})</b> <span className="note">Usually the least to talk about</span></summary><div className="ax-grid" style={{ marginTop: 10 }}>{mid.map((s) => <Card key={s.name} s={s} />)}</div></details> : null}
        {t.history ? <details className="ins-res"><summary><b>Compare rounds</b></summary>
          <table className="t" style={{ marginTop: 8 }}><thead><tr><th>Scale</th>{t.history.cols.map((c) => <th key={c}>{c}</th>)}</tr></thead><tbody>{t.history.rows.map((r) => <tr key={r.name}><td>{r.name}</td>{r.vals.map((v, n) => <td key={n}>{v ?? "–"}</td>)}</tr>)}</tbody></table></details> : null}
      </div>
    </section>
  );
}
