"use client";
import { useEffect, useRef, useState } from "react";
import DotFace from "@/components/DotFace";
import type { FaceLive } from "@/components/MatrixFace";

/**
 * A looping picture of the "talk through my presentation" feature: Sam speaks, the deck turns to the slide she is on,
 * a hand-drawn note appears on it, and the key pointers collect on the right. Pure animation: no microphone, no network.
 */
const STEPS = [
  { slide: 0, say: "Let's start with your opening. Lead with the result, then explain.", point: "Open with the result, not the background", note: "under" },
  { slide: 1, say: "On slide 2, the Middle East dip is the first thing they will ask about.", point: "Slide 2: have the reason for the dip ready", note: "circle" },
  { slide: 2, say: "Slide 3 is your ask. Say the number first, then why it is worth it.", point: "Slide 3: say AED 1.2m before the reasons", note: "tick" },
  { slide: 3, say: "Finish on slide 4 with one clear decision you want from the room.", point: "Slide 4: end on one decision", note: "arrow" },
] as const;
const STEP_MS = 6200;

export default function SlideTalk() {
  const live = useRef<FaceLive>({ mode: "idle", level: 0 });
  const [i, setI] = useState(0);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    const t0 = performance.now();
    const id = window.setInterval(() => {
      const el = performance.now() - t0, n = Math.floor(el / STEP_MS) % STEPS.length, within = el % STEP_MS;
      setI((p) => { if (p !== n) setTurn((x) => x + 1); return n; });
      if (within < 4600) { const l = 0.3 + 0.35 * Math.abs(Math.sin(el / 140)) * Math.abs(Math.sin(el / 430)); live.current = { mode: "speaking", level: l, bands: [l, l * 0.8, l * 0.6, l * 0.4] }; }
      else live.current = { mode: "listening", level: 0.12 };
    }, 60);
    return () => window.clearInterval(id);
  }, []);
  const cur = STEPS[i]!;
  return (
    <div className="st">
      <div className="st-deck" aria-label="A presentation, with Sam's notes drawn on it">
        <div className="st-bar"><span>Q3 review.pdf</span><b key={turn} className="st-flip">Sam is on slide {cur.slide + 1} of 4</b></div>
        <div className="st-slides">
          {/* Slide 1 */}
          <div className={`st-slide${cur.slide === 0 ? " on" : cur.slide > 0 ? " past" : ""}`}>
            <small>Q3 REVIEW</small><h4>Revenue up 18%, margin up two points</h4><p>Prepared for the leadership team</p>
            <svg viewBox="0 0 300 187" className="st-ink"><path d="M30 62 C 90 70, 170 56, 252 64" className={cur.note === "under" && cur.slide === 0 ? "draw" : ""} /></svg>
          </div>
          {/* Slide 2 */}
          <div className={`st-slide${cur.slide === 1 ? " on" : cur.slide > 1 ? " past" : ""}`}>
            <small>SLIDE 2</small><h4>Revenue by region</h4>
            <div className="st-bars"><i style={{ height: "70%" }}><em>UK</em></i><i style={{ height: "82%" }}><em>GCC</em></i><i style={{ height: "36%" }}><em>ME</em></i><i style={{ height: "64%" }}><em>Asia</em></i></div>
            <svg viewBox="0 0 300 200" className="st-ink"><ellipse cx="186" cy="118" rx="34" ry="52" className={cur.note === "circle" && cur.slide === 1 ? "draw" : ""} /><path d="M222 78 C 250 52, 262 44, 270 40" className={cur.note === "circle" && cur.slide === 1 ? "draw d2" : ""} /><text x="226" y="34" className={cur.note === "circle" && cur.slide === 1 ? "word" : "word hid"}>why?</text></svg>
          </div>
          {/* Slide 3 */}
          <div className={`st-slide${cur.slide === 2 ? " on" : cur.slide > 2 ? " past" : ""}`}>
            <small>SLIDE 3</small><h4>Our proposal</h4><p className="st-big">AED 1.2m</p><p>Three new coaches, one regional hub</p>
            <svg viewBox="0 0 300 200" className="st-ink"><path d="M60 126 C 100 134, 150 120, 214 128" className={cur.note === "tick" && cur.slide === 2 ? "draw" : ""} /><path d="M236 108 l 12 14 l 26 -34" className={cur.note === "tick" && cur.slide === 2 ? "draw d2" : ""} /></svg>
          </div>
          {/* Slide 4 */}
          <div className={`st-slide${cur.slide === 3 ? " on" : ""}`}>
            <small>SLIDE 4</small><h4>Next steps</h4><ul><li>Approve the budget</li><li>Confirm the hub city</li><li>Start in January</li></ul>
            <svg viewBox="0 0 300 200" className="st-ink"><path d="M240 160 C 200 120, 150 100, 112 96" className={cur.note === "arrow" && cur.slide === 3 ? "draw" : ""} /><path d="M128 84 l -16 12 l 18 10" className={cur.note === "arrow" && cur.slide === 3 ? "draw d2" : ""} /><text x="196" y="178" className={cur.note === "arrow" && cur.slide === 3 ? "word" : "word hid"}>one ask</text></svg>
          </div>
        </div>
        <div className="st-dots" aria-hidden="true">{STEPS.map((_, k) => <span key={k} className={k === i ? "on" : ""} />)}</div>
      </div>
      <div className="st-side">
        <div className="st-sam">
          <div className="st-face"><DotFace live={live} mood="neutral" label="Sam, the practice partner, talking through the slides" /></div>
          <p key={`s${turn}`} className="st-say"><b>Sam</b>{cur.say}</p>
        </div>
        <div className="st-points"><h4>Key points</h4>
          <ul>{STEPS.map((s, k) => <li key={k} className={k <= i ? "on" : ""}><span>{k <= i ? "✓" : ""}</span>{s.point}</li>)}</ul>
        </div>
      </div>
    </div>
  );
}
