"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Faq, Module, Scene } from "@/lib/learn/content";

/**
 * The Learn hub, used in both apps: overview video, a search box to find any feature,
 * and short interactive modules. Progress is kept in this browser only.
 * `base` turns a coachee tab name into a link; coaches pass "" and use paths directly.
 */
export default function LearnHub({ audience, modules, faq, script, base, videoSrc }: { audience: "coach" | "coachee"; modules: Module[]; faq: Faq[]; script: Scene[]; base: string; videoSrc: string | null }) {
  const key = `huvoxa-learn-${audience}`;
  const [done, setDone] = useState<Record<string, number>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => { try { setDone(JSON.parse(localStorage.getItem(key) || "{}")); } catch { /* ignore */ } }, [key]);
  const save = (id: string, n: number) => setDone((d) => { const v = { ...d, [id]: Math.max(d[id] ?? 0, n) }; try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ } return v; });
  const link = (to?: string) => (!to ? "#" : audience === "coach" ? to : `${base}?tab=${to}`);

  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    const parts = s.split(/\s+/);
    return faq.filter((f) => { const hay = `${f.q} ${f.a} ${f.words}`.toLowerCase(); return parts.every((p) => hay.includes(p)); }).slice(0, 5);
  }, [q, faq]);

  const total = modules.reduce((n, m) => n + m.steps.length, 0);
  const finished = modules.reduce((n, m) => n + Math.min(done[m.id] ?? 0, m.steps.length), 0);
  const mod = modules.find((m) => m.id === open) ?? null;

  return (
    <div className="stack lh">
      {videoSrc ? (
        <div className="panel lh-video"><video controls playsInline preload="metadata" src={videoSrc} poster={`${videoSrc.replace(/\.mp4$/, "")}.jpg`} /></div>
      ) : null}
      <details className="panel fold"><summary><strong>Read the {audience === "coach" ? "2-minute" : "90-second"} overview</strong></summary>
        <ol className="lh-script">{script.map((s) => <li key={s.t}><span>{s.t}</span>{s.say}</li>)}</ol>
      </details>

      <div className="panel lh-ask">
        <h2>Ask or find anything</h2>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={audience === "coach" ? "e.g. record a session, invoice, sponsor" : "e.g. practise, experiment, notes"} aria-label="Search the app" />
        {hits.map((h) => (
          <div key={h.q} className="lh-hit"><strong>{h.q}</strong><p>{h.a}</p>{h.to ? <Link href={link(h.to)} className="btn small">{h.toLabel ?? "Open"}</Link> : null}</div>
        ))}
        {q.trim().length >= 2 && hits.length === 0 ? <p className="note">Nothing matched. Try one word, like “notes” or “share”.</p> : null}
      </div>

      <div className="lh-prog"><span>{finished} of {total} steps done</span><i><b style={{ width: `${total ? (finished / total) * 100 : 0}%` }} /></i></div>

      {!mod ? (
        <div className="lh-grid">{modules.map((m) => { const d = Math.min(done[m.id] ?? 0, m.steps.length); return (
          <button key={m.id} className="panel lh-card" onClick={() => setOpen(m.id)}>
            <span className="lh-ic" aria-hidden="true">{m.icon}</span>
            <strong>{m.title}</strong><span className="note">{m.blurb}</span>
            <em>{d === m.steps.length ? "Done ✓" : d ? `${d}/${m.steps.length} steps` : `${m.minutes} min`}</em>
          </button>); })}</div>
      ) : <Player m={mod} start={Math.min(done[mod.id] ?? 0, mod.steps.length - 1)} link={link} onStep={(n) => save(mod.id, n)} onBack={() => setOpen(null)} />}
    </div>
  );
}

function Player({ m, start, link, onStep, onBack }: { m: Module; start: number; link: (to?: string) => string; onStep: (n: number) => void; onBack: () => void }) {
  const [i, setI] = useState(start);
  const [pick, setPick] = useState<number | null>(null);
  const s = m.steps[i]!;
  const last = i === m.steps.length - 1;
  const ok = pick !== null && s.check ? pick === s.check.answer : false;
  const next = () => { onStep(i + 1); if (last) onBack(); else { setI(i + 1); setPick(null); } };
  return (
    <div className="panel lh-play">
      <button className="linkish" onClick={onBack}>‹ All topics</button>
      <div className="lh-dots" aria-label={`Step ${i + 1} of ${m.steps.length}`}>{m.steps.map((_, k) => <i key={k} className={k <= i ? "on" : ""} />)}</div>
      <h2>{s.title}</h2>
      <p className="lh-body">{s.body}</p>
      {s.to ? <Link href={link(s.to)} className="btn">{s.toLabel ?? "Try it"}</Link> : null}
      {s.check ? (
        <div className="lh-check"><strong>{s.check.q}</strong>
          {s.check.options.map((o, k) => <button key={o} className={`lh-opt${pick === k ? (k === s.check!.answer ? " good" : " bad") : ""}`} onClick={() => setPick(k)}>{o}</button>)}
          {pick !== null ? <p className="note">{ok ? "Right. " : "Not quite. "}{s.check.why}</p> : null}
        </div>
      ) : null}
      <div className="lh-nav">
        {i > 0 ? <button className="btn ghost" onClick={() => { setI(i - 1); setPick(null); }}>Back</button> : <span />}
        <button className="btn" onClick={next} disabled={!!s.check && pick === null}>{last ? "Finish" : "Next"}</button>
      </div>
    </div>
  );
}
