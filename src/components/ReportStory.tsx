"use client";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buildCoachingReport, exampleScores } from "@/lib/assessments/report-template";
import { buildStory, curveFor, defaultTarget, zoneOf, type Story } from "@/lib/assessments/story";
import { stagesForTheme, parseLink } from "@/lib/assessments/model-map";
import { linksFor } from "@/lib/assessments/links";
import { treeFor, nodeFor } from "@/lib/assessments/tree";
import { matchCombos, type ScoreSet } from "@/lib/assessments/combos";
import { wholePicture, type Gap } from "@/lib/assessments/whole";
import { JOB_LEVELS, getJobLevel } from "@/lib/model/job-levels";
import { explainAction, saveDetailedAction } from "@/app/actions/walkthrough";
import type { ExplainedT } from "@/lib/walkthrough/service";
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

function sampleBlank(_id: string): Record<string, number> { return {}; }
const levelClass = (n: number) => (n >= 75 ? "good" : n >= 55 ? "mid" : "bad");

type Tag = { text: string; tone: "warn" | "good" | "grow" | "plain" | "quiet" };
function tagFor(curve: Story["curve"], zone: "high" | "mid" | "low"): Tag {
  if (zone === "mid") return { text: "In the middle", tone: "quiet" };
  if (curve === "preference") return { text: zone === "high" ? "Strong preference" : "Light preference", tone: "plain" };
  if (curve === "more") return zone === "high" ? { text: "A strength", tone: "good" } : { text: "Room to grow", tone: "grow" };
  return zone === "high" ? { text: "Worth a look", tone: "warn" } : { text: "Well settled", tone: "good" };
}

export type CoacheeView = {
  id: string;
  role: { level: string | null; title: string | null };
  scores: ScoreSet;
  gaps: Gap[];
  goal: string | null;
  /** Credits left on the managed option; null when the coach uses their own key (nothing is charged). */
  credits: number | null;
};

/** Sample scores for the sample page: the top level from the catalogue example, the levels below spread around their parent. */
function sampleScores(a: string): Record<string, number> {
  const base = exampleScores(a);
  const tree = treeFor(a);
  const plugin = getAssessment(a);
  if (!tree || !plugin) return base;
  const out: Record<string, number> = { ...base };
  for (const n of tree.nodes) {
    if (n.group || out[n.name] !== undefined) continue;
    const sc = plugin.scales.find((x) => x.name === n.name);
    if (!sc) continue;
    const par = n.parent ? out[n.parent] : undefined;
    let h = 0; for (const ch of n.name) h = (h * 31 + ch.charCodeAt(0)) % 997;
    const centre = par !== undefined ? par : sc.min + (sc.max - sc.min) / 2;
    out[n.name] = Math.round(Math.min(sc.max, Math.max(sc.min, centre + ((h % 37) - 18) / 100 * (sc.max - sc.min))));
  }
  return out;
}

const MOVE_LABEL = { stable: "Will not move", slow: "Moves slowly", trainable: "Can be trained" } as const;

export default function ReportStory({ assessments, coachee }: { assessments: { id: string; name: string }[]; coachee?: CoacheeView }) {
  const router = useRouter();
  const [a, setA] = useState(assessments[0]!.id);
  const [m, setM] = useState("grow");
  const initial = (id: string) => (coachee ? { ...sampleBlank(id), ...(coachee.scores[id] ?? {}) } : sampleScores(id));
  const [scores, setScores] = useState<Record<string, number>>(() => initial(assessments[0]!.id));
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [pressure, setPressure] = useState(false);
  const [exampleLevel, setExampleLevel] = useState("manager");
  const [ai, setAi] = useState<Record<string, ExplainedT | { error: string } | "loading">>({});
  const [saving, startSave] = useTransition();
  const [saved, setSaved] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [focus, setFocus] = useState<string | null>(null);
  const [custom, setCustom] = useState<Record<string, number>>({});
  const [enter, setEnter] = useState(false);
  const [pick, setPick] = useState(0);
  const [plan, setPlan] = useState({ moment: "", instead: "", will: "", see: "", say: "", who: "", ask: "", hard: "", then: "", check: "" });
  const [copied, setCopied] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  const plugin = getAssessment(a)!;
  const tree = treeFor(a);
  const model = getModel(m);
  const notes = SCALE_NOTES[a] ?? {};
  const role = coachee ? coachee.role : { level: exampleLevel, title: null };
  const level = getJobLevel(role.level);
  const tipFor = (name: string) => nodeFor(a, name)?.about || notes[name] || "";
  const report = useMemo(() => buildCoachingReport({ assessmentId: a, modelId: m, coachee: "Sample coachee", scores: Object.fromEntries(plugin.scales.filter((s) => !nodeFor(a, s.name)?.parent && scores[s.name] !== undefined).map((s) => [s.name, scores[s.name]!])) }), [a, m, scores, plugin]);

  // Every scale that can carry a score, in report order, with how deep it sits.
  const all = useMemo(() => {
    const nodes = tree?.nodes ?? plugin.scales.map((s) => ({ name: s.name, depth: 1, group: false, parent: null as string | null, kids: [] as string[] }));
    return nodes.map((n) => {
      const sc = plugin.scales.find((x) => x.name === n.name);
      const score = n.group ? null : scores[n.name] ?? null;
      const p = score === null || !sc ? null : (score - sc.min) / (sc.max - sc.min);
      let curve: Story["curve"] = "preference";
      try { if (!n.group) curve = curveFor(a, n.name); } catch { /* group */ }
      return { name: n.name, depth: n.depth, group: n.group, parent: n.parent, kids: n.kids, min: sc?.min ?? 0, max: sc?.max ?? 100, score, p, zone: p === null ? null : zoneOf(p), curve };
    });
  }, [tree, plugin, scores, a]);
  const rowOpen = (r: { parent: string | null }): boolean => {
    let p = r.parent;
    while (p) { if (!open.has(p)) return false; p = nodeFor(a, p)?.parent ?? null; }
    return true;
  };
  const visible = all.filter(rowOpen);
  const scored = all.filter((r) => r.score !== null);
  const standing = [...scored].sort((x, y) => {
    const k = (r: typeof x) => (r.zone === "mid" ? 0 : 1) * 10 + Math.abs(r.p! - 0.5) + ((r.curve === "overplay" || r.curve === "less") && r.zone === "high" ? 0.6 : 0) - (r.depth > 1 ? 0.3 : 0);
    return k(y) - k(x);
  });
  const current = focus && scored.find((r) => r.name === focus) ? focus : standing[0]?.name ?? null;
  const cur = all.find((r) => r.name === current);
  const target = cur && cur.score !== null ? Math.round(custom[cur.name] ?? defaultTarget(cur.curve, cur.min, cur.max, cur.score)) : 0;
  const story = useMemo(() => (cur && cur.score !== null ? buildStory({ assessmentId: a, scale: cur.name, score: cur.score, target, modelId: m, role }) : null), [a, cur?.name, cur?.score, target, m, role.level]); // eslint-disable-line react-hooks/exhaustive-deps

  // Combinations and the whole picture use every assessment we have for this coachee (sample mode: just this one).
  const scoreSet: ScoreSet = useMemo(() => (coachee ? { ...coachee.scores, [a]: scores } : { [a]: scores }), [coachee, a, scores]);
  const combos = useMemo(() => matchCombos(scoreSet), [scoreSet]);
  const whole = useMemo(() => (coachee ? wholePicture(scoreSet, coachee.gaps) : []), [coachee, scoreSet]);

  useEffect(() => { setPick(0); }, [current]);
  const go = (n: number) => { setStep(n); top.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const choose = (name: string, to?: number) => { setFocus(name); if (to !== undefined) go(to); };
  const toggle = (name: string) => setOpen((o) => { const n = new Set(o); if (n.has(name)) n.delete(name); else n.add(name); return n; });
  const stageTag = (scale: string) => {
    const ids = linksFor(a, scale).map((l) => parseLink(l).theme);
    const first = ids.flatMap((t) => stagesForTheme(model, t))[0];
    return model.stages.length ? (first ? `${model.name} · ${first.label}` : null) : null;
  };
  const switchAssessment = (id: string) => { setA(id); setScores(initial(id)); setFocus(null); setCustom({}); setStep(0); setOpen(new Set()); setPressure(false); };

  const aiKey = `${a}|${cur?.name}|${target}|${m}`;
  const aiState = ai[aiKey];
  const outOfCredits = !!coachee && coachee.credits !== null && coachee.credits < 1;
  const runExplain = async () => {
    if (!coachee || !cur) return;
    setAi((x) => ({ ...x, [aiKey]: "loading" }));
    const r = await explainAction(coachee.id, { assessmentId: a, scale: cur.name, target, modelId: m });
    setAi((x) => ({ ...x, [aiKey]: r.ok ? r.data : { error: r.error } }));
    router.refresh(); // the credit pill at the top right updates
  };
  const saveScores = () => {
    if (!coachee) return;
    startSave(async () => {
      const r = await saveDetailedAction(coachee.id, a, scores);
      setSaved(r.ok ? "Saved as a new round of results." : r.error ?? "Could not save.");
      if (r.ok) router.refresh();
    });
  };

  const moments = level?.moments ?? [];
  const chosen = story ? story.exercises[Math.min(pick, story.exercises.length - 1)]! : null;
  const planText = story ? [
    `Working on: ${story.scale} (${story.score}${story.curve === "preference" ? "" : ` towards ${story.target}`})`,
    `When: ${plan.moment || "(pick a moment)"}`,
    `I will: ${plan.will || chosen?.title || ""} instead of: ${plan.instead || story.looks}`,
    `I will know it is working when I see: ${plan.see}`,
    `Others might say: ${plan.say}`,
    `Support: ${plan.who} (ask: ${plan.ask})`,
    `If ${plan.hard || "it gets hard"}, then I will ${plan.then}`,
    `Check in: ${plan.check}`,
  ].join("\n") : "";

  const bar = (r: (typeof all)[number]) => (
    <span className="rx-track"><i className="z1" /><i className="z2" /><i className="z3" />{r.p !== null ? <em style={{ left: `${r.p * 100}%` }} className={r.zone ?? ""}>{r.score}</em> : null}</span>
  );

  return (
    <div className="rx" ref={top}>
      <div className="rx-top panel">
        <label>Assessment<br /><select value={a} onChange={(e) => switchAssessment(e.target.value)}>{assessments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <div>
          <span className="rx-lab">Coaching model</span>
          <div className="rx-chips" role="tablist" aria-label="Coaching model">
            {COACHING_MODELS.map((x) => <button key={x.id} type="button" role="tab" aria-selected={m === x.id} className={m === x.id ? "on" : ""} onClick={() => setM(x.id)}>{x.name}</button>)}
          </div>
        </div>
        {coachee ? (
          <div><span className="rx-lab">Role</span><div className="rx-role">{level ? level.name : "Job level not set"}{role.title ? `, ${role.title}` : ""}</div>{!level ? <span className="rx-note">Set it on the Setup tab to make examples specific.</span> : null}</div>
        ) : (
          <label>Example job level<br /><select value={exampleLevel} onChange={(e) => setExampleLevel(e.target.value)}>{JOB_LEVELS.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        )}
      </div>

      <div className="rx-layers" aria-label="The four layers, always underneath">
        {LAYERS.map(([id, label]) => <span key={id} className={STEPS[step]!.layer === id ? "on" : ""}>{label}</span>)}
      </div>
      <nav className="rx-steps" aria-label="Steps">
        {STEPS.map((st, i) => (
          <button key={st.title} type="button" className={i === step ? "on" : i < step ? "done" : ""} onClick={() => go(i)}>
            <b>{i + 1}</b><span>{st.title}</span>
          </button>
        ))}
      </nav>

      {/* 1. Picture */}
      {step === 0 ? (
        <div className="rx-grid">
          <div className="panel rx-main">
            <h2>Here is your picture</h2>
            <p className="rx-sub">{plugin.name}: {scored.filter((r) => r.depth === 1 && r.zone === "high").length} of the main scales in the upper range, {scored.filter((r) => r.depth === 1 && r.zone === "low").length} in the lower range. Hover a name to see what it looks at. Use the arrow to open what sits underneath. Click a bar to explore it.</p>
            <div className="rx-chart">
              <div className="rx-axis"><span>Lower</span><span>Middle</span><span>Upper</span></div>
              {visible.map((r) => (
                <div key={r.name} className={`rx-line d${Math.min(r.depth, 3)}`}>
                  {r.kids.length ? <button type="button" className="rx-arrow" aria-label={open.has(r.name) ? `Hide ${r.name} detail` : `Show ${r.name} detail`} aria-expanded={open.has(r.name)} onClick={() => toggle(r.name)}>{open.has(r.name) ? "▾" : "▸"}</button> : <span className="rx-arrow" />}
                  {r.group ? (
                    <button type="button" className="rx-grouphead" onClick={() => toggle(r.name)}><Tip text={tipFor(r.name)}>{r.name}</Tip> <em>{r.kids.length} scales</em></button>
                  ) : enter ? (
                    <label className="rx-enterrow"><span className="rx-name"><Tip text={tipFor(r.name)}>{r.name}</Tip></span><input type="range" min={r.min} max={r.max} value={r.score ?? r.min} onChange={(e) => setScores({ ...scores, [r.name]: Number(e.target.value) })} /><b>{r.score ?? "-"}</b></label>
                  ) : (
                    <button type="button" className={`rx-row ${r.score === null ? "off" : ""}`} onClick={() => r.score !== null && choose(r.name, 2)} disabled={r.score === null}>
                      <span className="rx-name"><Tip text={tipFor(r.name)}>{r.name}</Tip></span>{bar(r)}
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="rx-actions">
              <button type="button" className="rx-link" onClick={() => setEnter((v) => !v)}>{enter ? "Done entering" : "Enter or change results"}</button>
              {enter && coachee ? <button type="button" className="btn" disabled={saving} onClick={saveScores}>{saving ? "Saving…" : "Save these scores"}</button> : null}
              {saved ? <span className="rx-note">{saved}</span> : null}
            </div>
            {enter ? <p className="rx-note">Open a scale with the arrow to enter the subscale scores from the full report. Everything you enter is used in the story, the combinations and the AI explanation.</p> : null}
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
        <div>
          <div className="panel">
            <h2>What stands out</h2>
            <p className="rx-sub">The scales furthest from the middle. Pick the ones the coachee reacts to.</p>
            <div className="rx-cards">
              {standing.slice(0, 6).map((r) => {
                const tag = tagFor(r.curve, r.zone!);
                const st = buildStory({ assessmentId: a, scale: r.name, score: r.score!, modelId: m, role });
                const stage = stageTag(r.name);
                return (
                  <button type="button" key={r.name} className={`rx-card ${tag.tone}`} onClick={() => choose(r.name, 2)}>
                    <span className={`rx-tag ${tag.tone}`}>{tag.text}</span>
                    <h3><Tip text={tipFor(r.name)}>{r.name}</Tip></h3>
                    {r.parent ? <span className="rx-parent">within {r.parent}</span> : null}
                    <span className="rx-mini"><i style={{ width: `${r.p! * 100}%` }} /></span>
                    <p>{st.looks}</p>
                    {stage ? <span className="rx-stage">{stage}</span> : null}
                    <span className="rx-go">Explore →</span>
                  </button>
                );
              })}
            </div>
          </div>

          {combos.length ? (
            <div className="panel">
              <h2>What the combinations say</h2>
              <p className="rx-sub">Two scales together tell us more than either alone. These are hypotheses to test with the coachee, not conclusions.</p>
              {combos.map((c) => (
                <div className="rx-combo" key={c.id}>
                  <h3>{c.title}</h3>
                  <p className="rx-pair">{[c.a, c.b].map((r) => `${r[1]} ${r[2]}`).join(" + ")}{c.a[0] !== c.b[0] ? " (across two assessments)" : ""}</p>
                  <dl>
                    <dt>What it tells us</dt><dd>{c.tells}</dd>
                    <dt>How it plays out{level ? ` as a ${level.name.toLowerCase()}` : ""}</dt><dd>{c.plays}</dd>
                    <dt>How to coach it</dt><dd>{c.coach}</dd>
                    <dt>Ask</dt><dd className="ask">{c.ask}</dd>
                  </dl>
                </div>
              ))}
            </div>
          ) : null}

          {coachee ? (
            <div className="panel">
              <h2>The whole picture</h2>
              <p className="rx-sub">Every assessment and the pre-coaching questionnaire, put side by side by what they say about the person. Agreement is a finding. Disagreement is the best question to ask.</p>
              {whole.length ? whole.slice(0, 8).map((t) => (
                <div className={`rx-whole ${t.verdict}`} key={t.theme}>
                  <h3>{t.label}</h3>
                  {t.note ? <p className="rx-wnote">{t.note}</p> : null}
                  <div className="rx-ev">
                    {t.strengths.slice(0, 4).map((e, i) => <span key={`s${i}`} className="good" title={e.assessment}>{e.scale}: strong</span>)}
                    {t.watch.slice(0, 4).map((e, i) => <span key={`w${i}`} className="warn" title={e.assessment}>{e.scale}: {e.zone}</span>)}
                    {t.style.slice(0, 3).map((e, i) => <span key={`y${i}`} className="plain" title={e.assessment}>{e.scale}: {e.zone}</span>)}
                  </div>
                </div>
              )) : <p className="rx-note">Add more results and the needs analysis to see how they line up.</p>}
              {coachee.goal ? <p className="rx-note">Their goal: {coachee.goal}</p> : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* 3. Explore */}
      {step === 2 && story && cur ? (
        <div>
          <div className="rx-pick">{[...scored].filter((r) => r.depth === 1 || r.name === current || (r.zone && r.zone !== "mid")).slice(0, 40).map((r) => <button type="button" key={r.name} className={r.name === current ? "on" : ""} onClick={() => setFocus(r.name)}>{r.name}</button>)}</div>
          <div className="rx-grid">
            <div className="panel rx-main">
              <h2><Tip text={tipFor(cur.name)}>{cur.name}</Tip></h2>
              {cur.parent ? <p className="rx-parent">within {cur.parent}</p> : null}
              <p className="rx-sub">{story.about}</p>
              <p className={`rx-move ${story.move}`}><b>{MOVE_LABEL[story.move]}.</b> {story.moveNote}</p>
              <p className="rx-looks"><b>What it looks like at {story.zone === "mid" ? "this level" : `${story.zone === "high" ? "the high" : "the low"} end`}:</b> {story.looks}</p>
              <div className="rx-slide">
                <div className="rx-slide-top"><span>{story.curve === "preference" ? "Their preference" : "Where you are"} <b>{cur.score}</b></span><span>{story.curve === "preference" ? "How hard to lean on it" : "Where we could aim"} <b>{target}</b></span></div>
                <div className="rx-slider">
                  <i className="mark" style={{ left: `${((cur.score! - cur.min) / (cur.max - cur.min)) * 100}%` }} title="Where you are now" />
                  <input type="range" min={cur.min} max={cur.max} value={target} aria-label={`Aim for ${cur.name}`} onChange={(e) => setCustom({ ...custom, [cur.name]: Number(e.target.value) })} />
                </div>
                <div className="rx-slide-ends"><span>Lower</span><span>Higher</span></div>
                <div className="rx-quick">
                  <button type="button" onClick={() => setCustom({ ...custom, [cur.name]: cur.score! })}>Where I am</button>
                  <button type="button" onClick={() => setCustom({ ...custom, [cur.name]: defaultTarget(cur.curve, cur.min, cur.max, cur.score!) })}>{story.curve === "preference" ? "Balanced use" : "Suggested aim"}</button>
                </div>
                {story.curve === "preference" ? <p className="rx-note">The score itself will not change. The dial shows how hard they lean on this preference at work: very high or very low use strains the areas on the right.</p> : null}
              </div>
              <div className="rx-three">
                <div className="best"><b>At its best</b><p>{story.card.best}</p></div>
                <div className="cost"><b>{story.curve === "preference" ? "When it strains" : "When it costs"}</b><p>{story.card.costs}</p></div>
                <div className="chg"><b>{story.direction === "hold" ? "As it stands" : "If we move it"}</b><p>{story.card.change}</p></div>
              </div>
              {story.inRole.length ? (
                <div className="rx-inrole">
                  <b>Where this shows up for a {level!.name.toLowerCase()}</b>
                  <ul>{story.inRole.map((t) => <li key={t}>{t}</li>)}</ul>
                </div>
              ) : <p className="rx-note">Set the job level to see where this shows up in their week.</p>}

              <div className="rx-ai">
                <h3>Explain this to me</h3>
                {!coachee ? <p className="rx-note">On a coachee&apos;s walkthrough, this writes a plain explanation of this result using everything we know about them: their job level, goal, questionnaire answers and other assessments. It costs 1 credit.</p>
                  : aiState && aiState !== "loading" && !("error" in aiState) ? (
                    <div className="rx-ai-out">
                      <p>{aiState.explain}</p>
                      {aiState.connects ? <p><b>How it links to their other results:</b> {aiState.connects}</p> : null}
                      {aiState.ask.length ? <><b>Ask</b><ul>{aiState.ask.map((q) => <li key={q}>{q}</li>)}</ul></> : null}
                      {aiState.try ? <p><b>Try this week:</b> {aiState.try}</p> : null}
                      <p className="rx-note">AI-written. Check it against what you know about the coachee.</p>
                    </div>
                  ) : (
                    <>
                      {aiState && aiState !== "loading" && "error" in aiState ? <p className="rx-err">{aiState.error}</p> : null}
                      <button type="button" className="btn" disabled={aiState === "loading" || outOfCredits} onClick={runExplain}>{aiState === "loading" ? "Writing…" : "Explain this to me · 1 credit"}</button>
                      {outOfCredits ? <p className="rx-err">You are out of credits. <Link href="/billing">Top up</Link> to use AI.</p> : null}
                    </>
                  )}
              </div>
            </div>
            <aside className="panel rx-side">
              {story.domains ? (
                <>
                  <h3>{pressure && story.pressured ? "Under pressure" : "What it could change"}</h3>
                  <p className="rx-note">A way to talk it through, not a prediction.</p>
                  {story.pressured ? (
                    <div className="rx-toggle" role="group" aria-label="Normal days or under pressure">
                      <button type="button" className={!pressure ? "on" : ""} onClick={() => setPressure(false)}>Normal days</button>
                      <button type="button" className={pressure ? "on" : ""} onClick={() => setPressure(true)}>Under pressure</button>
                    </div>
                  ) : null}
                  {(pressure && story.pressured ? story.pressured : story.domains).map((d) => (
                    <div className="rx-meter" key={d.id}>
                      <div className="rx-meter-top"><Tip text={d.hint}>{d.label}</Tip><span className={d.delta > 0 ? "up" : d.delta < 0 ? "down" : ""}>{d.delta > 0 ? "+" : ""}{d.delta || ""}</span></div>
                      <div className="rx-bar"><i className="now" style={{ width: `${d.now}%` }} /><i className={`then ${levelClass(d.then)}`} style={{ width: `${d.then}%` }} /></div>
                      <div className="rx-meter-lab"><span>{d.nowLabel}</span>{d.delta !== 0 ? <span>→ {d.thenLabel}</span> : null}</div>
                    </div>
                  ))}
                </>
              ) : null}
            </aside>
          </div>
        </div>
      ) : null}

      {/* 4. Develop */}
      {step === 3 && story ? (
        <div className="rx-grid">
          <div className="panel rx-main">
            <h2>How to coach {story.scale}</h2>
            <p className={`rx-move ${story.move}`}><b>{MOVE_LABEL[story.move]}.</b> {story.moveNote}</p>
            <ol className="rx-guide">
              {story.guide.map((g) => <li key={g.step}><b>{g.step}</b><p>{g.text}</p></li>)}
            </ol>
            <h2>In the conversation</h2>
            <p className="rx-sub">{model.stages.length ? `${model.name}: each stage with a question for ${story.scale}.` : "The four layers, with a question for " + story.scale + "."}</p>
            <ol className="rx-time">
              {story.stages.map((st) => (
                <li key={st.stageId} className={st.specific ? "hot" : ""}>
                  <span className="rx-dot" />
                  <div><b>{st.label}</b> <em>{st.layer}</em><p className="rx-prompt">{st.prompt}</p>{st.specific ? <p className="rx-ask">{st.specific}</p> : null}</div>
                </li>
              ))}
            </ol>
          </div>
          <aside className="panel rx-side">
            <h3>Try this week</h3>
            <p className="rx-note">{story.curve === "preference" ? `Using ${story.scale} on purpose, without changing the score.` : story.direction === "down" ? `Easing ${story.scale} back from ${story.score} towards ${story.target}.` : story.direction === "up" ? `Building ${story.scale} from ${story.score} towards ${story.target}.` : `Working with ${story.scale} as it is.`}</p>
            {story.exercises.map((e, i) => (
              <button type="button" key={e.title} className={`rx-ex ${pick === i ? "on" : ""}`} onClick={() => setPick(i)}>
                <span className="rx-ex-top"><b>{e.title}</b><em>{e.minutes} min</em></span>
                <span>{e.how}</span>
                {e.inRole ? <span className="rx-where">{e.inRole}</span> : null}
              </button>
            ))}
          </aside>
        </div>
      ) : null}

      {/* 5. Commit */}
      {step === 4 && story && chosen ? (
        <div className="rx-grid">
          <div className="panel rx-main">
            <h2>Make it theirs</h2>
            <p className="rx-sub">One specific moment, one specific behaviour, and how they will know it is working. Fill it in together.</p>
            <div className="rx-sum"><div><span>Working on</span><b>{story.scale}</b></div><div><span>{story.curve === "preference" ? "Preference" : "From"}</span><b>{story.score}</b></div><div><span>{story.curve === "preference" ? "Lean on it" : "Towards"}</span><b>{story.target}</b></div></div>

            <div className="rx-step"><b>1. Pick the moment</b>
              <div className="rx-moments">{moments.map((mo) => <button type="button" key={mo} className={plan.moment === mo ? "on" : ""} onClick={() => setPlan({ ...plan, moment: mo })}>{mo}</button>)}</div>
              <input value={plan.moment} onChange={(e) => setPlan({ ...plan, moment: e.target.value })} placeholder="Or write your own moment" />
            </div>
            <div className="rx-step"><b>2. Say it as a sentence</b>
              <p className="rx-sentence">In <em>{plan.moment || "this moment"}</em>, I will <em>{plan.will || chosen.title.toLowerCase()}</em> instead of <em>{plan.instead || "my usual pattern"}</em>.</p>
              <label>I will<input value={plan.will} onChange={(e) => setPlan({ ...plan, will: e.target.value })} placeholder={chosen.title} /></label>
              <label>Instead of<input value={plan.instead} onChange={(e) => setPlan({ ...plan, instead: e.target.value })} placeholder={story.looks.split(/(?<=\.)\s/)[0]} /></label>
              <p className="rx-note">{chosen.how}</p>
            </div>
            <div className="rx-step"><b>3. How we will know it is working</b>
              <label>What I would see in myself<input value={plan.see} onChange={(e) => setPlan({ ...plan, see: e.target.value })} placeholder="e.g. I ask two questions before giving my view" /></label>
              <label>What others might say<input value={plan.say} onChange={(e) => setPlan({ ...plan, say: e.target.value })} placeholder="e.g. 'You listened to us this time'" /></label>
            </div>
            <div className="rx-step"><b>4. Support</b>
              <label>Who will help<input value={plan.who} onChange={(e) => setPlan({ ...plan, who: e.target.value })} placeholder={level ? level.people[0] : "e.g. my manager"} /></label>
              <label>What I will ask them<input value={plan.ask} onChange={(e) => setPlan({ ...plan, ask: e.target.value })} placeholder="e.g. Tell me after the meeting if I cut anyone off" /></label>
            </div>
            <div className="rx-step"><b>5. If it gets hard</b>
              <label>If<input value={plan.hard} onChange={(e) => setPlan({ ...plan, hard: e.target.value })} placeholder="e.g. I feel myself getting impatient" /></label>
              <label>Then I will<input value={plan.then} onChange={(e) => setPlan({ ...plan, then: e.target.value })} placeholder="e.g. slow down, take a breath and ask one question" /></label>
            </div>
            <div className="rx-step"><b>6. Check in</b>
              <label>Date<input type="date" value={plan.check} onChange={(e) => setPlan({ ...plan, check: e.target.value })} /></label>
              <p className="rx-note">Ask at the check-in: What did you do? What happened? What did others notice? What will you keep, change or drop?</p>
            </div>
            <button type="button" className="btn ghost" onClick={async () => { try { await navigator.clipboard.writeText(planText); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ } }}>{copied ? "Copied" : "Copy the plan"}</button>
          </div>
          <aside className="panel rx-side">
            <h3>What could be different</h3>
            {story.domains ? story.domains.filter((d) => d.delta !== 0).slice(0, 3).map((d) => <p key={d.id} className="rx-gain"><b>{d.label}</b><span>{d.nowLabel} → {d.thenLabel}</span></p>) : null}
            {story.curve === "preference" ? <p className="rx-note">A preference does not change. Agree how you will notice it helping, and not straining.</p> : null}
            <p className="rx-note">Look at the results again in six to eight weeks and ask what moved.{story.move === "stable" ? " The score will stay the same: look at behaviour instead." : ""}</p>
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
