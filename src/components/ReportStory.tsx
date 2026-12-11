"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { buildCoachingReport, exampleScores } from "@/lib/assessments/report-template";
import { buildStory, curveFor, defaultTarget, zoneOf, type Story } from "@/lib/assessments/story";
import { stagesForTheme, SCALE_MAP, parseLink, THEMES } from "@/lib/assessments/model-map";
import { COACHING_MODELS, getModel } from "@/lib/model/coaching-models";
import { getAssessment } from "@/lib/assessments/registry";
import { SCALE_NOTES } from "@/lib/assessments/scale-notes";

const STEPS = [
  { title: "Your picture", layer: "relationship", line: "Set the scene" },
  { title: "What stands out", layer: "insight", line: "Notice" },
  { title: "Explore one", layer: "insight", line: "Understand" },
  { title: "Develop it", layer: "change", line: "Try" },
  { title: "Commit", layer: "transfer", line: "Keep it going" },
] as const;
const LAYERS = [["relationship", "Relationship"], ["insight", "Insight"], ["change", "Change"], ["transfer", "Transfer"]] as const;

/** Hover (or tap, or keyboard focus) explanation. */
function Tip({ text, children }: { text: string; children: ReactNode }) {
  const [on, setOn] = useState(false);
  if (!text) return <>{children}</>;
  return (
    <span className="rx-tipwrap" tabIndex={0} onMouseEnter={() => setOn(true)} onMouseLeave={() => setOn(false)} onFocus={() => setOn(true)} onBlur={() => setOn(false)} onClick={() => setOn((v) => !v)}>
      <span className="rx-tipped">{children}</span>
      {on ? <span className="rx-tip" role="tooltip">{text}</span> : null}
    </span>
  );
}

const levelClass = (n: number) => (n >= 75 ? "good" : n >= 55 ? "mid" : "bad");

type Tag = { text: string; tone: "warn" | "good" | "grow" | "plain" | "quiet" };
function tagFor(curve: Story["curve"], zone: "high" | "mid" | "low"): Tag {
  if (zone === "mid") return { text: "In the middle", tone: "quiet" };
  if (curve === "preference") return { text: zone === "high" ? "Strong preference" : "Light preference", tone: "plain" };
  if (curve === "more") return zone === "high" ? { text: "A strength", tone: "good" } : { text: "Room to grow", tone: "grow" };
  return zone === "high" ? { text: "Worth a look", tone: "warn" } : { text: "Well settled", tone: "good" };
}

export default function ReportStory({ assessments }: { assessments: { id: string; name: string }[] }) {
  const [a, setA] = useState(assessments[0]!.id);
  const [m, setM] = useState("grow");
  const [scores, setScores] = useState<Record<string, number>>(() => exampleScores(assessments[0]!.id));
  const [step, setStep] = useState(0);
  const [focus, setFocus] = useState<string | null>(null);
  const [custom, setCustom] = useState<Record<string, number>>({});
  const [enter, setEnter] = useState(false);
  const [pick, setPick] = useState(0);
  const [plan, setPlan] = useState({ when: "", hard: "", who: "", check: "" });
  const top = useRef<HTMLDivElement>(null);

  const plugin = getAssessment(a)!;
  const model = getModel(m);
  const notes = SCALE_NOTES[a] ?? {};
  const report = useMemo(() => buildCoachingReport({ assessmentId: a, modelId: m, coachee: "Sample coachee", scores }), [a, m, scores]);

  const rows = plugin.scales.map((s) => {
    const score = scores[s.name] ?? null;
    const p = score === null ? null : (score - s.min) / (s.max - s.min);
    return { ...s, score, p, zone: p === null ? null : zoneOf(p), curve: curveFor(a, s.name) };
  });
  const scored = rows.filter((r) => r.score !== null);
  const standing = [...scored].sort((x, y) => {
    const k = (r: typeof x) => (r.zone === "mid" ? 0 : 1) * 10 + Math.abs(r.p! - 0.5) + ((r.curve === "overplay" || r.curve === "less") && r.zone === "high" ? 0.6 : 0);
    return k(y) - k(x);
  });
  const current = focus && scored.find((r) => r.name === focus) ? focus : standing[0]?.name ?? null;
  const cur = rows.find((r) => r.name === current);
  const target = cur && cur.score !== null ? Math.round(custom[cur.name] ?? defaultTarget(cur.curve, cur.min, cur.max, cur.score)) : 0;
  const story = useMemo(() => (cur && cur.score !== null ? buildStory({ assessmentId: a, scale: cur.name, score: cur.score, target, modelId: m }) : null), [a, cur?.name, cur?.score, target, m]);

  useEffect(() => { setPick(0); }, [current]);
  const go = (n: number) => { setStep(n); top.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const choose = (name: string, to?: number) => { setFocus(name); if (to !== undefined) go(to); };
  const stageTag = (scale: string) => {
    const ids = (SCALE_MAP[a]?.[scale] ?? []).map((l) => parseLink(l).theme);
    const first = ids.flatMap((t) => stagesForTheme(model, t))[0];
    return model.stages.length ? (first ? `${model.name} · ${first.label}` : null) : null;
  };

  return (
    <div className="rx" ref={top}>
      <div className="rx-top panel">
        <label>Assessment<br /><select value={a} onChange={(e) => { setA(e.target.value); setScores(exampleScores(e.target.value)); setFocus(null); setCustom({}); setStep(0); }}>{assessments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <div>
          <span className="rx-lab">Coaching model</span>
          <div className="rx-chips" role="tablist" aria-label="Coaching model">
            {COACHING_MODELS.map((x) => <button key={x.id} type="button" role="tab" aria-selected={m === x.id} className={m === x.id ? "on" : ""} onClick={() => setM(x.id)}>{x.name}</button>)}
          </div>
        </div>
      </div>

      <div className="rx-layers" aria-label="The four layers, always underneath">
        {LAYERS.map(([id, label]) => <span key={id} className={STEPS[step]!.layer === id ? "on" : ""}>{label}</span>)}
      </div>
      <nav className="rx-steps" aria-label="Steps">
        {STEPS.map((s, i) => (
          <button key={s.title} type="button" className={i === step ? "on" : i < step ? "done" : ""} onClick={() => go(i)}>
            <b>{i + 1}</b><span>{s.title}</span>
          </button>
        ))}
      </nav>

      {/* 1. Picture */}
      {step === 0 ? (
        <div className="rx-grid">
          <div className="panel rx-main">
            <h2>Here is your picture</h2>
            <p className="rx-sub">{plugin.name}: {scored.filter((r) => r.zone === "high").length} in the upper range, {scored.filter((r) => r.zone === "low").length} in the lower range. Hover a name to see what it looks at. Click a bar to explore it.</p>
            <div className="rx-chart">
              <div className="rx-axis"><span>Lower</span><span>Middle</span><span>Upper</span></div>
              {rows.map((r) => (
                <button type="button" key={r.name} className={`rx-row ${r.score === null ? "off" : ""}`} onClick={() => r.score !== null && choose(r.name, 2)} disabled={r.score === null}>
                  <span className="rx-name"><Tip text={notes[r.name] ?? ""}>{r.name}</Tip></span>
                  <span className="rx-track"><i className="z1" /><i className="z2" /><i className="z3" />{r.p !== null ? <em style={{ left: `${r.p * 100}%` }} className={r.zone ?? ""}>{r.score}</em> : null}</span>
                </button>
              ))}
            </div>
            <button type="button" className="rx-link" onClick={() => setEnter((v) => !v)}>{enter ? "Hide" : "Enter or change results"}</button>
            {enter ? (
              <div className="rx-enter">
                {plugin.scales.map((s) => (
                  <label key={s.id}><span>{s.name}</span><input type="range" min={s.min} max={s.max} value={scores[s.name] ?? s.min} onChange={(e) => setScores({ ...scores, [s.name]: Number(e.target.value) })} /><b>{scores[s.name] ?? "-"}</b></label>
                ))}
              </div>
            ) : null}
          </div>
          <aside className="panel rx-side">
            <h3>How to use this with your coachee</h3>
            <ol>
              <li>Start with the picture. Ask what they notice first.</li>
              <li>Pick the one or two scales that matter for their goal.</li>
              <li>Move a score to see what it could change, then choose what to try.</li>
            </ol>
            {report.patterns.length ? <div className="rx-pattern"><b>{report.patterns[0]!.title}</b><p>{report.patterns[0]!.why}</p></div> : null}
            <p className="rx-note">Scores show preferences and tendencies, not ability. Let the coachee say what fits.</p>
          </aside>
        </div>
      ) : null}

      {/* 2. Stands out */}
      {step === 1 ? (
        <div className="panel">
          <h2>What stands out</h2>
          <p className="rx-sub">The scales furthest from the middle. Pick the ones the coachee reacts to.</p>
          <div className="rx-cards">
            {standing.slice(0, 6).map((r) => {
              const tag = tagFor(r.curve, r.zone!);
              const st = buildStory({ assessmentId: a, scale: r.name, score: r.score!, modelId: m });
              const stage = stageTag(r.name);
              return (
                <button type="button" key={r.name} className={`rx-card ${tag.tone}`} onClick={() => choose(r.name, 2)}>
                  <span className={`rx-tag ${tag.tone}`}>{tag.text}</span>
                  <h3><Tip text={notes[r.name] ?? ""}>{r.name}</Tip></h3>
                  <span className="rx-mini"><i style={{ width: `${r.p! * 100}%` }} /></span>
                  <p>{r.zone === "high" && (r.curve === "overplay" || r.curve === "less") ? st.card.costs : st.card.best}</p>
                  {stage ? <span className="rx-stage">{stage}</span> : null}
                  <span className="rx-go">Explore →</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* 3. Explore */}
      {step === 2 && story && cur ? (
        <div>
          <div className="rx-pick">{scored.map((r) => <button type="button" key={r.name} className={r.name === current ? "on" : ""} onClick={() => setFocus(r.name)}>{r.name}</button>)}</div>
          <div className="rx-grid">
            <div className="panel rx-main">
              <h2><Tip text={notes[cur.name] ?? ""}>{cur.name}</Tip></h2>
              <p className="rx-sub">{story.about}</p>
              {story.curve === "preference" ? (
                <p className="rx-note">This is a preference, so there is no better or worse place to be. Look at when it helps and when it strains.</p>
              ) : (
                <div className="rx-slide">
                  <div className="rx-slide-top"><span>Where you are <b>{cur.score}</b></span><span>Where we could aim <b>{target}</b></span></div>
                  <div className="rx-slider">
                    <i className="mark" style={{ left: `${((cur.score! - cur.min) / (cur.max - cur.min)) * 100}%` }} title="Where you are now" />
                    <input type="range" min={cur.min} max={cur.max} value={target} aria-label={`Aim for ${cur.name}`} onChange={(e) => setCustom({ ...custom, [cur.name]: Number(e.target.value) })} />
                  </div>
                  <div className="rx-slide-ends"><span>Lower</span><span>Higher</span></div>
                  <div className="rx-quick">
                    <button type="button" onClick={() => setCustom({ ...custom, [cur.name]: cur.score! })}>Where I am</button>
                    <button type="button" onClick={() => setCustom({ ...custom, [cur.name]: defaultTarget(cur.curve, cur.min, cur.max, cur.score!) })}>Suggested aim</button>
                  </div>
                </div>
              )}
              <div className="rx-three">
                <div className="best"><b>At its best</b><p>{story.card.best}</p></div>
                <div className="cost"><b>{story.curve === "preference" ? "When it strains" : "When it costs"}</b><p>{story.card.costs}</p></div>
                <div className="chg"><b>{story.direction === "hold" ? "As it stands" : "If we move it"}</b><p>{story.card.change}</p></div>
              </div>
            </div>
            <aside className="panel rx-side">
              {story.domains ? (
                <>
                  <h3>What it could change</h3>
                  <p className="rx-note">A way to talk it through, not a prediction.</p>
                  {story.domains.map((d) => (
                    <div className="rx-meter" key={d.id}>
                      <div className="rx-meter-top"><Tip text={d.hint}>{d.label}</Tip><span className={d.delta > 0 ? "up" : d.delta < 0 ? "down" : ""}>{d.delta > 0 ? "+" : ""}{d.delta || ""}</span></div>
                      <div className="rx-bar"><i className="now" style={{ width: `${d.now}%` }} /><i className={`then ${levelClass(d.then)}`} style={{ width: `${d.then}%` }} /></div>
                      <div className="rx-meter-lab"><span>{d.nowLabel}</span>{d.delta !== 0 ? <span>→ {d.thenLabel}</span> : null}</div>
                    </div>
                  ))}
                </>
              ) : (
                <><h3>Why it matters</h3><p className="rx-note">Preferences matter when the role asks for the opposite. Ask where this one helps in their job and where it gets in the way.</p></>
              )}
            </aside>
          </div>
        </div>
      ) : null}

      {/* 4. Develop */}
      {step === 3 && story ? (
        <div className="rx-grid">
          <div className="panel rx-main">
            <h2>In the conversation</h2>
            <p className="rx-sub">{model.stages.length ? `${model.name}: each stage with a question for ${story.scale}.` : "The four layers, with a question for " + story.scale + "."}</p>
            <ol className="rx-time">
              {story.stages.map((s) => (
                <li key={s.stageId} className={s.specific ? "hot" : ""}>
                  <span className="rx-dot" />
                  <div><b>{s.label}</b> <em>{s.layer}</em><p className="rx-prompt">{s.prompt}</p>{s.specific ? <p className="rx-ask">{s.specific}</p> : null}</div>
                </li>
              ))}
            </ol>
          </div>
          <aside className="panel rx-side">
            <h3>Try this week</h3>
            <p className="rx-note">{story.direction === "down" ? `Easing ${story.scale} back from ${story.score} towards ${story.target}.` : story.direction === "up" ? `Building ${story.scale} from ${story.score} towards ${story.target}.` : `Working with ${story.scale} as it is.`}</p>
            {story.exercises.map((e, i) => (
              <button type="button" key={e.title} className={`rx-ex ${pick === i ? "on" : ""}`} onClick={() => setPick(i)}>
                <span className="rx-ex-top"><b>{e.title}</b><em>{e.minutes} min</em></span>
                <span>{e.how}</span>
              </button>
            ))}
          </aside>
        </div>
      ) : null}

      {/* 5. Commit */}
      {step === 4 && story ? (
        <div className="rx-grid">
          <div className="panel rx-main">
            <h2>Make it theirs</h2>
            <div className="rx-sum"><div><span>Working on</span><b>{story.scale}</b></div><div><span>From</span><b>{story.score}</b></div><div><span>Towards</span><b>{story.target}</b></div></div>
            <div className="rx-chosen"><span>First step</span><b>{story.exercises[Math.min(pick, story.exercises.length - 1)]!.title}</b><p>{story.exercises[Math.min(pick, story.exercises.length - 1)]!.how}</p></div>
            <label>When and where<input value={plan.when} onChange={(e) => setPlan({ ...plan, when: e.target.value })} placeholder="e.g. Tuesday's team meeting" /></label>
            <label>If it gets hard, I will<input value={plan.hard} onChange={(e) => setPlan({ ...plan, hard: e.target.value })} placeholder="e.g. take a breath and ask a question first" /></label>
            <label>Who will notice first<input value={plan.who} onChange={(e) => setPlan({ ...plan, who: e.target.value })} placeholder="e.g. my team lead" /></label>
            <label>Check in on<input type="date" value={plan.check} onChange={(e) => setPlan({ ...plan, check: e.target.value })} /></label>
          </div>
          <aside className="panel rx-side">
            <h3>What could be different</h3>
            {story.domains ? story.domains.filter((d) => d.delta !== 0).slice(0, 3).map((d) => <p key={d.id} className="rx-gain"><b>{d.label}</b><span>{d.nowLabel} → {d.thenLabel}</span></p>) : <p className="rx-note">Agree how you will notice the preference helping, and not straining.</p>}
            <p className="rx-note">Look at the results again in six to eight weeks and ask what moved.</p>
          </aside>
        </div>
      ) : null}

      {(step === 2 || step === 3 || step === 4) && !story ? <div className="panel"><p>Enter a score for at least one scale on step 1 to continue.</p></div> : null}

      <div className="rx-nav">
        <button type="button" className="btn ghost" disabled={step === 0} onClick={() => go(step - 1)}>Back</button>
        <button type="button" className="btn" disabled={step === STEPS.length - 1} onClick={() => go(step + 1)}>Next: {STEPS[Math.min(step + 1, STEPS.length - 1)]!.title}</button>
      </div>
    </div>
  );
}
