import Link from "next/link";
import { nextStep, pathSteps, type PathState } from "@/lib/path/next";

/** The coaching path for one coachee: where you are, and the one next thing, with its button. */
export default function CoachPath({ coacheeId, name, state }: { coacheeId: string; name: string; state: PathState }) {
  const steps = pathSteps(state);
  const nx = nextStep(state);
  const doneN = steps.filter((s) => s.done).length;
  const href = nx.href ?? `/coachees/${coacheeId}?tab=${nx.tab}${nx.view ? `&v=${nx.view}` : ""}`;
  return (
    <section className="cp panel">
      <div className="cp-head"><span className="eyebrow">Your coaching path with {name}</span><span className="note">{doneN} of {steps.length} done</span></div>
      <ol className="cp-steps">{steps.map((s) => <li key={s.key} className={s.done ? "done" : s.key === nx.stepKey ? "now" : ""}><i>{s.done ? "✓" : ""}</i><span>{s.title}</span></li>)}</ol>
      <div className="cp-next"><div><span className="eyebrow">Do this next</span><h3>{nx.title}</h3><p className="note">{nx.why}</p></div><Link className="btn" href={href}>{nx.label}</Link></div>
    </section>
  );
}
