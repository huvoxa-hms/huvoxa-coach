"use client";
import { useEffect, useState } from "react";

const STEPS = [
  { k: "Before", t: "Walk in knowing exactly where to go.", d: "Your briefing is ready: what happened since last time, which commitments were kept, which layer of the work you are in, and the question worth opening with.",
    ui: (<div className="mk-ui"><div className="mk-ui-h"><b>Session 4 briefing</b><span className="pill">Insight layer</span></div>
      <div className="mk-ui-r"><i>Since last time</i>2 of 3 experiments kept. One stalled on delegation.</div>
      <div className="mk-ui-r"><i>Pattern</i>Energy dips are tied to back-to-back meetings.</div>
      <div className="mk-ui-r hl"><i>Open with</i>&ldquo;What would handing this over make possible?&rdquo;</div></div>) },
  { k: "During", t: "Be fully present. We handle the rest.", d: "Your coachee agrees on their own phone before anything is recorded. Tag the moments that matter as they happen. A transcript is waiting when you finish.",
    ui: (<div className="mk-ui"><div className="mk-ui-h"><b>Live session</b><span className="pill live">● Recording</span></div>
      <div className="mk-ui-r"><i>Consent</i>Agreed by the coachee at 10:02, on their phone</div>
      <div className="mk-ui-tags"><span>Breakthrough</span><span>Commitment</span><span>Resistance</span><span>Insight</span></div>
      <div className="mk-ui-r"><i>Timer</i>34:12 · Explore → Shift</div></div>) },
  { k: "After", t: "A finished debrief and recap in minutes.", d: "A first-draft debrief and a recap for your coachee, written for you to edit. Nothing reaches them until you say so.",
    ui: (<div className="mk-ui"><div className="mk-ui-h"><b>Recap for your coachee</b><span className="pill">Draft</span></div>
      <div className="mk-ui-r">You noticed your best weeks start with a protected morning. This week, try one handover and tell me what it frees up.</div>
      <div className="mk-ui-btns"><span className="b p">Approve and send</span><span className="b">Edit</span></div></div>) },
  { k: "Between", t: "The coaching keeps going, in their pocket.", d: "Your coachee has their own private app: experiments, reflections, reminders, messages, and a voice partner to rehearse the conversation they are dreading.",
    ui: (<div className="mk-ui"><div className="mk-ui-h"><b>Their week</b><span className="pill">App</span></div>
      <div className="mk-ui-r"><i>Experiment</i>Hand over one report, by Friday</div>
      <div className="mk-ui-r"><i>Reflection shared</i>&ldquo;It felt easier than I expected.&rdquo;</div>
      <div className="mk-ui-r hl"><i>Practice</i>2 of 3 conversations left this week</div></div>) },
];

export default function Journey() {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => { if (!auto) return; const t = window.setInterval(() => setI((x) => (x + 1) % STEPS.length), 5500); return () => window.clearInterval(t); }, [auto]);
  const s = STEPS[i]!;
  return (
    <div className="mk-journey">
      <div className="mk-j-tabs" role="tablist">
        {STEPS.map((x, k) => <button key={x.k} role="tab" aria-selected={k === i} className={k === i ? "on" : ""} onClick={() => { setAuto(false); setI(k); }}><span>{k + 1}</span>{x.k}</button>)}
      </div>
      <div className="mk-j-body" key={s.k}>
        <div><h3 style={{ fontSize: "clamp(26px,3vw,36px)", lineHeight: 1.12, margin: "0 0 12px" }}>{s.t}</h3><p className="mk-lead" style={{ fontSize: 18 }}>{s.d}</p></div>
        <div>{s.ui}<span className="mk-sample" style={{ display: "block", textAlign: "center", marginTop: 8 }}>Example screen</span></div>
      </div>
    </div>
  );
}
