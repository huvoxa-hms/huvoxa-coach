"use client";
import { useMemo, useState } from "react";
import { explainCombination, keyOf, type Item } from "@/lib/assessments/explainer";

export type PoolItem = { assessmentId: string; assessment: string; scale: string; score: number; zone: "high" | "mid" | "low"; kind: string; depth: number };

const KIND_COLOR: Record<string, string> = { strength: "#1f9d6b", settled: "#1f9d6b", watch: "#d4402f", gap: "#e08a1a", style: "#3b6fb6" };
const LINK_COLOR = { reinforce: "#0b1f3a", offset: "#2a8f9d", tension: "#8a4fb6", add: "#9aa5b1" } as const;
const LINK_LABEL = { reinforce: "Feeds", offset: "Cushions", tension: "Pulls against", add: "Adds up" } as const;
const TONE_BG = { power: "#e3f4ea", shadow: "#fdf0dc", risk: "#fbe4df", style: "#e6eefb", mixed: "#eef1f5" } as const;
const SC = ["#0b1f3a", "#b8923a", "#2a8f9d", "#8a4fb6", "#e0609a"];
const verdict = (n: number) => (n >= 75 ? "Working well" : n >= 55 ? "Mixed" : "Under strain");
const levelClass = (n: number) => (n >= 75 ? "good" : n >= 55 ? "mid" : "bad");

/** Pick scales (tap or drag) into the box and see what they say together. */
export default function CombinationExplainer({ pool, start }: { pool: PoolItem[]; start?: string[] }) {
  const [sel, setSel] = useState<string[]>(start ?? []);
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<string>("all");
  const [over, setOver] = useState(false);
  const [subs, setSubs] = useState(false);
  const byKey = useMemo(() => new Map(pool.map((p) => [keyOf(p.assessmentId, p.scale), p])), [pool]);
  const assessments = useMemo(() => [...new Map(pool.map((p) => [p.assessmentId, p.assessment])).entries()], [pool]);

  const add = (k: string) => setSel((s) => (s.includes(k) || s.length >= 5 ? s : [...s, k]));
  const drop = (k: string) => setSel((s) => s.filter((x) => x !== k));
  const shown = pool
    .filter((p) => (only === "all" || p.assessmentId === only) && (!q || p.scale.toLowerCase().includes(q.toLowerCase())) && (p.depth === 1 || subs || !!q))
    .sort((a, b) => (a.zone === "mid" ? 1 : 0) - (b.zone === "mid" ? 1 : 0) || a.depth - b.depth)
    .slice(0, 48);

  const res = useMemo(() => explainCombination(sel.flatMap((k) => { const p = byKey.get(k); return p ? [{ assessmentId: p.assessmentId, scale: p.scale, score: p.score }] : []; })), [sel, byKey]);

  // Constellation: items on a circle, links between them.
  const W = 460, H = 300, cx = W / 2, cy = H / 2, R = 105;
  const pos = (i: number, n: number) => {
    if (n === 2) return { x: cx + (i === 0 ? -150 : 150), y: cy - 15 };
    const a = (-Math.PI / 2) + (i * 2 * Math.PI) / n;
    return { x: cx + 150 * Math.cos(a), y: cy - 15 + 82 * Math.sin(a) };
  };

  return (
    <div className="cx">
      <div className="cx-pool panel">
        <h3>1. Pick scales</h3>
        <p className="rx-note">Tap a scale, or drag it into the box. Two to five, from any assessment.</p>
        <div className="cx-filter">
          <input placeholder="Search a scale" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search scales" />
          <select value={only} onChange={(e) => setOnly(e.target.value)} aria-label="Assessment">
            <option value="all">All assessments</option>
            {assessments.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
          </select>
        </div>
        <label className="cx-check"><input type="checkbox" checked={subs} onChange={(e) => setSubs(e.target.checked)} /> Include subscales</label>
        <div className="cx-chips">
          {shown.map((p) => {
            const k = keyOf(p.assessmentId, p.scale);
            return (
              <button key={k} type="button" draggable className={`cx-chip ${sel.includes(k) ? "used" : ""} ${p.depth > 1 ? "sub" : ""}`} style={{ borderColor: KIND_COLOR[p.kind] }}
                onDragStart={(e) => e.dataTransfer.setData("text/plain", k)} onClick={() => (sel.includes(k) ? drop(k) : add(k))}
                title={p.assessment}>
                <i style={{ background: KIND_COLOR[p.kind] }} />{p.scale}<b>{p.score}</b>
              </button>
            );
          })}
        </div>
      </div>

      <div className="cx-stage">
        <div className={`cx-box ${over ? "over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const k = e.dataTransfer.getData("text/plain"); if (byKey.has(k)) add(k); }}>
          {sel.length === 0 ? <p className="cx-empty">Drop scales here</p> : null}
          {sel.map((k) => { const p = byKey.get(k); return p ? <button type="button" key={k} className="cx-in" style={{ borderColor: KIND_COLOR[p.kind] }} onClick={() => drop(k)} aria-label={`Remove ${p.scale}`}>{p.scale} <b>{p.score}</b> <span>×</span></button> : null; })}
        </div>

        {!res ? <div className="cx-hint panel"><h3>2. See what they say together</h3><p>Add at least two scales. Try <b>Bold</b> with <b>Skeptical</b>, or a DiSC style with an EQ-i scale.</p></div> : (
          <div className="cx-result">
            <div className="cx-head" style={{ background: TONE_BG[res.tone] }}>
              <span className="cx-tone">{res.tone === "risk" ? "Watch" : res.tone === "power" ? "Strength" : res.tone === "shadow" ? "Strength + shadow" : res.tone === "style" ? "Style" : "Mixed"}</span>
              <h2>{res.headline}</h2>
            </div>

            <svg viewBox={`0 0 ${W} ${H}`} className="cx-map" role="img" aria-label="How the scales relate">
              {res.links.map((l) => {
                const ia = res.items.findIndex((x) => x.key === l.a), ib = res.items.findIndex((x) => x.key === l.b);
                const A = pos(ia, res.items.length), B = pos(ib, res.items.length);
                const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
                return (
                  <g key={l.a + l.b}>
                    <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={LINK_COLOR[l.type]} strokeWidth={l.type === "add" ? 2 : 4} strokeDasharray={l.type === "offset" ? "8 6" : l.type === "tension" ? "2 6" : undefined} strokeLinecap="round" />
                    <rect x={mx - 42} y={my - 11} width={84} height={22} rx={11} fill="#fff" stroke={LINK_COLOR[l.type]} />
                    <text x={mx} y={my + 4} textAnchor="middle" fontSize="11" fill={LINK_COLOR[l.type]} fontWeight="700">{LINK_LABEL[l.type]}</text>
                  </g>
                );
              })}
              {res.items.map((it: Item, i) => { const P = pos(i, res.items.length); return (
                <g key={it.key}>
                  <circle cx={P.x} cy={P.y} r={36} fill="#fff" stroke={SC[i % SC.length]} strokeWidth="5" />
                  <circle cx={P.x} cy={P.y} r={30} fill={KIND_COLOR[it.kind]} />
                  <text x={P.x} y={P.y + 6} textAnchor="middle" fontSize="18" fontWeight="800" fill="#fff">{it.score}</text>
                  <text x={P.x} y={P.y + 52} textAnchor="middle" fontSize="13" fontWeight="700" fill="#0b1f3a">{it.scale.length > 18 ? it.scale.slice(0, 17) + "…" : it.scale}</text>
                </g>
              ); })}
            </svg>
            <div className="cx-scales">{res.items.map((it, i) => <span key={it.key}><i style={{ background: SC[i % SC.length] }} />{it.scale} <small>{it.assessment}</small></span>)}</div>
            <div className="cx-legend"><span style={{ background: KIND_COLOR.strength }} />Strength<span style={{ background: KIND_COLOR.watch }} />Watch-out<span style={{ background: KIND_COLOR.gap }} />Room to grow<span style={{ background: KIND_COLOR.style }} />Style</div>

            <div className="cx-areas panel">
              <h3>What it does to work life</h3>
              <p className="rx-note">Long bar = that area of work is going well. The dots show where each scale would put it on its own. The bar is pulled towards the weakest.</p>
              {res.areas.map((a) => (
                <div className="cx-area" key={a.id}>
                  <span>{a.label}</span>
                  <div className="cx-bar"><i className={levelClass(a.combined)} style={{ width: `${a.combined}%` }} />{a.parts.map((p, pi) => <u key={p.key} style={{ left: `${p.level}%`, background: SC[pi % SC.length] }} title={byKey.get(p.key)?.scale} />)}</div>
                  <b className={levelClass(a.combined)}>{verdict(a.combined)}</b>
                </div>
              ))}
            </div>

            {res.authored.map((c) => (
              <div className="cx-expert" key={c.id}>
                <h3>{c.title}</h3>
                <p>{c.tells}</p>
                <details className="coach-only"><summary>How it plays out and how to coach it</summary><p>{c.plays}</p><p><b>Coach:</b> {c.coach}</p></details>
                <p className="ask coach-only">{c.ask}</p>
              </div>
            ))}
            <div className="cx-coach coach-only">
              <div><b>Coach it</b><p>{res.coach}</p></div>
              <div><b>Ask</b><p>{res.ask}</p></div>
            </div>
            <details className="cx-detail coach-only"><summary>What each one looks like</summary>
              <ul>{res.items.map((i) => <li key={i.key}><b>{i.scale}</b> ({i.assessment}): {i.short || "In the middle."}</li>)}</ul>
              {res.links.map((l) => <p key={l.a + l.b} className="rx-note">{byKey.get(l.a)?.scale} + {byKey.get(l.b)?.scale}: {l.why}</p>)}
            </details>
          </div>
        )}
      </div>
    </div>
  );
}
