import Link from "next/link";
import { checkInFormAction } from "@/app/actions/phase2";
import { startStandingAction } from "@/app/actions/rehearsal";
import { expState } from "@/lib/phase2/coachee-app";

export type Exp = { id: string; trigger: string; action: string; fallback: string | null; status: string; lastCheckin: string | null; lastCheckinAt: Date | null };
const DAY = 86_400_000;
/** "Ask Team member 1" reads oddly mid-sentence; lower the first letter unless it starts a name or acronym. */
const lc = (t: string) => (/^[A-Z][a-z]/.test(t) ? t[0]!.toLowerCase() + t.slice(1) : t);
const LAST: Record<string, string> = { tried: "Tried it", hard: "Tried it, but it was hard", not_yet: "Not yet" };

/** The log form: one short check-in instead of separate buttons, because "I tried it" and "it was hard" can both be true. */
function LogForm({ token, exp, measureLabel }: { token: string; exp: Exp; measureLabel?: string | null }) {
  return (
    <form action={checkInFormAction.bind(null, token, exp.id)} className="stack mx-form">
      <fieldset className="mx-out"><legend>How did it go?</legend>
        {([["tried", "I tried it"], ["hard", "I tried it, but it was hard"], ["not_yet", "Not yet"]] as const).map(([v, l], i) => <label key={v} className="mx-opt"><input type="radio" name="outcome" value={v} defaultChecked={i === 0} /><span>{l}</span></label>)}
      </fieldset>
      <fieldset className="mx-out"><legend>Who made the decision? <small>(optional)</small></legend>
        <div className="row">{([["me", "I did"], ["together", "Together"], ["them", "They did"]] as const).map(([v, l]) => <label key={v} className="mx-opt"><input type="radio" name="decidedBy" value={v} /><span>{l}</span></label>)}</div>
      </fieldset>
      {measureLabel ? <label className="f">{measureLabel} <small>(a number, optional)</small><input name="measure" inputMode="numeric" pattern="[0-9]*" maxLength={4} style={{ maxWidth: 140 }} /></label> : null}
      <label className="f">What happened? <small>(optional)</small><textarea name="happened" rows={2} maxLength={600} placeholder="One or two lines is plenty." /></label>
      <label className="f">What made it hard? <small>(optional)</small><textarea name="hard" rows={2} maxLength={400} /></label>
      <p className="note" style={{ margin: 0 }}>Your coach sees this before your next session. It is not shared with anyone else.</p>
      <div className="row"><button className="btn">Save check-in</button></div>
    </form>
  );
}

/**
 * One experiment, one next action. The big button changes with the stage:
 * never checked in → Rehearse (if practice is on) or Log; checked in a while ago → Log; logged recently → Review with my coach.
 */
export default function MyExperiment({ token, base, exp, canPractise, compact, measureLabel }: { token: string; base: string; exp: Exp; canPractise: boolean; compact?: boolean; measureLabel?: string | null }) {
  const st = expState(exp.status);
  if (exp.status !== "open") return <div className="mx"><p className="mx-t">If {lc(exp.trigger)}, I will {lc(exp.action)}.</p><span className={`pill ${st.tone}`}>{st.label}</span></div>;
  const recent = exp.lastCheckinAt && Date.now() - exp.lastCheckinAt.getTime() < 6 * DAY;
  const stage = !exp.lastCheckin ? (canPractise ? "rehearse" : "log") : recent ? "review" : "log";
  const primary = stage === "review";
  const steps = [["Rehearse", stage === "rehearse"], ["Log what happened", stage === "log"], ["Review with my coach", stage === "review"]] as const;
  return (
    <div className="mx">
      <p className="mx-t">If {lc(exp.trigger)}, I will {lc(exp.action)}.</p>
      {exp.fallback && !compact ? <p className="note" style={{ margin: "0 0 8px" }}>If that is hard: {exp.fallback}.</p> : null}
      <div className="mx-steps" aria-label="Where this experiment is">{steps.map(([l, on]) => <span key={l} className={on ? "on" : ""}>{l}</span>)}</div>
      {exp.lastCheckin ? <p className="note" style={{ margin: "6px 0" }}>Last check-in: {LAST[exp.lastCheckin] ?? exp.lastCheckin}{exp.lastCheckinAt ? `, ${exp.lastCheckinAt.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}</p> : null}
      {primary ? (
        <details className="ins-add mx-log" open><summary><span className="btn">Review with my coach</span></summary>
          <div className="mx-see">
            <b>What your coach sees</b>
            <p className="note" style={{ margin: "4px 0" }}>Your last check-in: {LAST[exp.lastCheckin ?? ""] ?? "none yet"}{exp.lastCheckinAt ? `, ${exp.lastCheckinAt.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}, with what you wrote and who made the decision.</p>
            <p className="note" style={{ margin: "4px 0" }}>Your private notebook stays private. Nothing in it reaches your coach unless you send it.</p>
            <div className="row"><Link className="btn ghost" href={`${base}?tab=messages`}>Message my coach about it</Link></div>
          </div>
        </details>
      ) : null}
      {canPractise ? <form action={startStandingAction.bind(null, token, `experiment:${exp.id}`)} className="row"><button className={stage === "rehearse" ? "btn" : "btn ghost"}>Rehearse this with Sam</button></form> : null}
      <details className="ins-add mx-log" open={stage === "log"}><summary><span className={primary ? "btn ghost" : "btn"}>Log what happened</span></summary><LogForm token={token} exp={exp} measureLabel={measureLabel} /></details>
    </div>
  );
}
