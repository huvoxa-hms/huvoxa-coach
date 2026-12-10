"use client";
import { useState } from "react";

const TABS = [
  { k: "Today", body: (<><div className="r"><b>Good morning</b>Your experiment: hand over one report. 2 days left.</div><div className="r"><b>Needs analysis</b>12 min · from your coach <span className="pill">New</span></div><div className="r"><b>Message from your coach</b>&ldquo;Proud of how you handled Tuesday.&rdquo;</div></>) },
  { k: "Goals", body: (<><div className="r"><b>My goal</b>Lead with clarity under pressure</div><div className="r"><b>Confidence</b><span className="mk-spark">▁▂▃▅▆▇</span> 4 → 8</div><div className="r"><b>Commitments</b>5 kept · 1 open</div></>) },
  { k: "Practice", body: (<><div className="r"><b>2 of 3 left this week</b>Pick who you will talk to</div><div className="r"><b>Sam · sceptical</b>A project is being cut. You tell the team.</div><div className="r"><b>Ayesha · anxious</b>You are asked for a raise you cannot give.</div></>) },
  { k: "Notes", body: (<><div className="r"><b>Reflection</b>What surprised me this week…</div><div className="r"><b>Topic for next time</b>Saying no without guilt</div><div className="r"><b>Private by default</b>You choose what your coach sees.</div></>) },
];
export default function PhoneApp() {
  const [i, setI] = useState(0);
  return (
    <div className="mk-phone2">
      <div className="mk-notch" />
      <div className="mk-p-screen" key={i}>{TABS[i]!.body}</div>
      <div className="mk-p-tabs">{TABS.map((t, k) => <button key={t.k} onClick={() => setI(k)} className={k === i ? "on" : ""}>{t.k}</button>)}</div>
    </div>
  );
}
