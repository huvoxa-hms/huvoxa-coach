import Link from "next/link";
import { MAPPABLE } from "@/lib/assessments/model-map";
import { catalogueItem } from "@/lib/assessments/catalogue";
import { itemFor } from "@/lib/assessments/explainer";
import { matchCombos, type ScoreSet } from "@/lib/assessments/combos";
import { wholePicture, type Gap } from "@/lib/assessments/whole";
import { nodeFor } from "@/lib/assessments/tree";
import { closePlanAction } from "@/app/actions/walkthrough";

type Plan = { id: string; assessmentId: string; scale: string; scoreFrom: number; aim: number; checkIn: string | null; plan: { will?: string; moment?: string } | null };

/** The coachee's results at a glance, with the way into the walkthrough and into Present mode. */
export default function ResultsSummary({ coacheeId, scores, gaps, plans }: { coacheeId: string; scores: ScoreSet; gaps: Gap[]; plans: Plan[] }) {
  const have = MAPPABLE.filter((x) => scores[x.id]);
  const items = have.flatMap((x) => Object.entries(scores[x.id]!).filter(([n]) => (nodeFor(x.id, n)?.depth ?? 1) === 1).map(([n, v]) => itemFor({ assessmentId: x.id, scale: n, score: v }))).filter((i): i is NonNullable<typeof i> => !!i && i.zone !== "mid");
  const strong = items.filter((i) => i.kind === "strength" || i.kind === "settled");
  const watch = items.filter((i) => i.kind === "watch" || i.kind === "gap");
  const combos = matchCombos(scores).slice(0, 3);
  const whole = wholePicture(scores, gaps).filter((t) => t.verdict === "agree-concern" || t.verdict === "blind-spot" || t.verdict === "hidden-strength").slice(0, 2);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="panel rs">
      <div className="rs-head">
        <div><h2>This coachee&apos;s results at a glance</h2><p className="note">{have.length ? `${have.length} assessment${have.length > 1 ? "s" : ""}: ${have.map((x) => catalogueItem(x.id)!.name).join(", ")}` : "No assessment results yet. Import them below, or open the walkthrough and enter scores."}</p></div>
        <div className="rs-btns"><Link className="btn" href={`/coachees/${coacheeId}/walkthrough`}>Walk through the results</Link><Link className="btn ghost" href={`/coachees/${coacheeId}/walkthrough?present=1`}>Show full screen to coachee</Link></div>
      </div>
      {have.length ? (
        <>
          <div className="rs-tiles"><div className="good"><b>{strong.length}</b><span>Strengths</span></div><div className="bad"><b>{watch.length}</b><span>Watch-outs</span></div><div className="plain"><b>{combos.length}</b><span>Combinations</span></div></div>
          <div className="rs-cols">
            <div><h3>Strengths</h3><div className="rs-chips good">{strong.slice(0, 6).map((i) => <span key={i.key} title={i.assessment}>{i.scale}</span>)}{!strong.length ? <em>None clearly high</em> : null}</div></div>
            <div><h3>Watch-outs</h3><div className="rs-chips bad">{watch.slice(0, 6).map((i) => <span key={i.key} title={i.assessment}>{i.scale}</span>)}{!watch.length ? <em>None clearly high</em> : null}</div></div>
          </div>
          {combos.length ? <div><h3>Combinations to explore</h3><ul className="rs-list">{combos.map((c) => <li key={c.id}><b>{c.title}</b> <span>{c.a[1]} + {c.b[1]}</span></li>)}</ul></div> : null}
          {whole.length ? <div><h3>Where the data agree or disagree</h3><ul className="rs-list">{whole.map((t) => <li key={t.theme}><b>{t.label}</b> <span>{t.note}</span></li>)}</ul></div> : null}
        </>
      ) : null}
      <div>
        <h3>Commitments</h3>
        {plans.length ? (
          <ul className="rs-plans">
            {plans.map((p) => (
              <li key={p.id} className={p.checkIn && p.checkIn <= today ? "due" : ""}>
                <div><b>{p.scale}</b> <span>{p.scoreFrom} → {p.aim}</span><p>{p.plan?.moment ? `In ${p.plan.moment}: ` : ""}{p.plan?.will ?? ""}</p></div>
                <div className="rs-due">{p.checkIn ? <span>{p.checkIn <= today ? "Check in now" : `Check in ${p.checkIn}`}</span> : <span>No date</span>}
                  <form action={closePlanAction.bind(null, coacheeId, p.id)}><button className="btn ghost" type="submit">Done</button></form></div>
              </li>
            ))}
          </ul>
        ) : <p className="note">None yet. They are saved from the last step of the walkthrough.</p>}
      </div>
    </div>
  );
}
