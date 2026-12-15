"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Guide } from "@/lib/learn/guides";
import type { Scene } from "@/lib/learn/content";

/**
 * The Learn hub, used in both apps: overview video, a search box, and one guide card per menu item.
 * Opening a card shows the full guide: where to find it, a real screenshot, step-by-step, an example.
 * "Read" ticks are kept in this browser only. `base` turns a coachee tab name into a link.
 */
export default function LearnHub({ audience, groups, guides, script, base, videoSrc }: { audience: "coach" | "coachee"; groups: string[]; guides: Guide[]; script: Scene[]; base: string; videoSrc: string | null }) {
  const key = `huvoxa-learn-read-${audience}`;
  const [read, setRead] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => { try { setRead(JSON.parse(localStorage.getItem(key) || "[]")); } catch { /* ignore */ } }, [key]);
  const openGuide = (id: string | null) => {
    setOpen(id);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
    if (id) setRead((r) => { if (r.includes(id)) return r; const v = [...r, id]; try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ } return v; });
  };
  const link = (to?: string) => (!to ? "#" : audience === "coach" ? to : `${base}?tab=${to}`);

  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    const parts = s.split(/\s+/);
    return guides.filter((g) => { const hay = `${g.title} ${g.summary} ${g.words} ${g.what} ${g.steps.map((x) => x.t + " " + x.d).join(" ")}`.toLowerCase(); return parts.every((p) => hay.includes(p)); }).slice(0, 6);
  }, [q, guides]);

  const g = guides.find((x) => x.id === open) ?? null;
  const idx = g ? guides.indexOf(g) : -1;

  return (
    <div className="stack lh">
      {!g ? (
        <>
          {videoSrc ? <div className="panel lh-video"><video controls playsInline preload="metadata" src={videoSrc} poster={`${videoSrc.replace(/\.mp4$/, "")}.jpg`} /></div> : null}
          <details className="panel fold"><summary><strong>Read the overview instead of watching it</strong></summary>
            <ol className="lh-script">{script.map((s, i) => <li key={i}>{s.say}</li>)}</ol>
          </details>
          <div className="panel lh-ask">
            <h2>Not sure where to start? Ask or search.</h2>
            <p className="note">Type what you want to do, in your own words. For example: {audience === "coach" ? "“record a session”, “invoice”, “add someone”" : "“practise”, “experiment”, “who sees my notes”"}.</p>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="What do you want to do?" aria-label="Search the guides" />
            {hits.map((h) => (
              <button key={h.id} className="lh-hit" onClick={() => { setQ(""); openGuide(h.id); }}><strong>{h.title}</strong><span>{h.summary}</span></button>
            ))}
            {q.trim().length >= 2 && hits.length === 0 ? <p className="note">Nothing matched. Try one simple word, like “notes” or “share”, or look through the cards below.</p> : null}
          </div>
          {groups.map((grp) => (
            <section key={grp} className="lh-sec">
              <h2 className="lh-gt">{grp}</h2>
              <div className="lh-grid">
                {guides.filter((x) => x.group === grp).map((x) => (
                  <button key={x.id} className="panel lh-card" onClick={() => openGuide(x.id)}>
                    <span className="lh-ic" aria-hidden="true">{x.icon}</span>
                    <strong>{x.title}</strong>
                    <span className="note">{x.summary}</span>
                    <em>{read.includes(x.id) ? "Read ✓" : "Read the guide ›"}</em>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </>
      ) : (
        <article className="panel lh-guide">
          <button className="linkish" onClick={() => openGuide(null)}>‹ All guides</button>
          <span className="eyebrow">{g.group}</span>
          <h1 className="lh-h1">{g.title}</h1>
          <p className="lh-lead">{g.summary}</p>
          <p className="lh-where"><b>Where to find it:</b> {g.where}</p>
          {g.shot ? <figure className={`lh-shot ${audience}`}><img src={`/learn/shots/${audience}-${g.shot}.webp`} alt={`What ${g.title} looks like`} loading="lazy" /><figcaption>What it looks like, with example data.</figcaption></figure> : null}
          {g.to ? <Link href={link(g.to)} className="btn lh-open">{g.toLabel ?? "Open it"}</Link> : null}
          <h2>What it is</h2><p className="lh-body">{g.what}</p>
          <h2>When to use it</h2><p className="lh-body">{g.when}</p>
          <h2>How to do it, step by step</h2>
          <ol className="lh-steps">{g.steps.map((s, i) => <li key={i}><b>{s.t}</b><p>{s.d}</p></li>)}</ol>
          <div className="lh-ex"><b>An example</b><p>{g.example}</p></div>
          {g.tips.length ? <><h2>Good to know</h2><ul className="lh-tips">{g.tips.map((t) => <li key={t}>{t}</li>)}</ul></> : null}
          <div className="lh-nav">
            {idx > 0 ? <button className="btn ghost" onClick={() => openGuide(guides[idx - 1]!.id)}>‹ {guides[idx - 1]!.title}</button> : <span />}
            {idx < guides.length - 1 ? <button className="btn" onClick={() => openGuide(guides[idx + 1]!.id)}>{guides[idx + 1]!.title} ›</button> : <span />}
          </div>
        </article>
      )}
    </div>
  );
}
