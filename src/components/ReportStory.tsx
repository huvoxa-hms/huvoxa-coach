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
import CombinationExplainer, { type PoolItem } from "@/components/CombinationExplainer";
import { itemFor, keyOf } from "@/lib/assessments/explainer";
import { explainAction, saveDetailedAction, savePlanAction } from "@/app/actions/walkthrough";
import type { ExplainedT } from "@/lib/walkthrough/service";
import { COACHING_MODELS, getModel } from "@/lib/model/coaching-models";
import { getAssessment } from "@/lib/assessments/registry";
import { SCALE_NOTES } from "@/lib/assessments/scale-notes";

const STEPS = [
  { title: "Your picture", layer: "relationship", line: "Set the scene" },
  { title: "What stands out", layer: "insight", line: "Notice" },
  { title: "Combine", layer: "insight", line: "Connect" },
  { title: "Explore one", layer: "insight", line: "Understand" },
  { title: "Develop it", layer: "change", line: "Try" },
  { title: "Commit", layer: "transfer", line: "Keep it going" },
] as const;
const first = (t: string) => t.split(/(?<=\.)\s/)[0] ?? t;

/** A score as a ring: the arc is where it sits between the lower and upper end. */
function Ring({ p, score, tone, size = 64 }: { p: number; score: number; tone: string; size?: number }) {
  const r = size / 2 - 6, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="rx-ringsvg" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e8edf3" strokeWidth="7" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${c * Math.max(0.03, p)} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" fontSize={size / 3.2} fontWeight="800" fill="#0b1f3a">{score}</text>
    </svg>
  );
}
const toneOf = (curve: string, zone: string | null) => (zone === "mid" || !zone ? "#8a97a6" : curve === "preference" ? "#3b6fb6" : curve === "more" ? (zone === "high" ? "#1f9d6b" : "#e08a1a") : zone === "high" ? "#d4402f" : "#1f9d6b");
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

export default function ReportStory({ assessments, coachee, startPresent = false }: { assessments: { id: string; name: string }[]; coachee?: CoacheeView; startPresent?: boolean }) {
  const router = useRouter();
  const [a, setA] = useState(assessments[0]!.id);
  const [m, setM] = useState("grow");
  const initial = (id: string) => (coachee ? { ...sampleBlank(id), ...(coachee.scores[id] ?? {}) } : sampleScores(id));
  const [scores, setScores] = useState<Record<string, number>>(() => initial(assessments[0]!.id));
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [pressure, setPressure] = useState(false);
  const [present, setPresent] = useState(startPresent);
  const [planSaved, setPlanSaved] = useState<string | null>(null);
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
  useEffect(() => { if (!present) return; const k = (e: KeyboardEvent) => { if (e.key === "Escape") setPresent(false); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [present]);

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
  const topStanding = standing.filter((r) => r.depth === 1 && !r.group);
  // Subscales are shown as the drivers inside a scale, never as equals: only the ones that are clearly high or low, two per scale at most.
  const drivers = (parent: string) => standing.filter((r) => r.parent === parent && r.zone !== "mid").slice(0, 2);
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

  const savePlan = () => {
    if (!coachee || !story) return;
    startSave(async () => {
      const r = await savePlanAction(coachee.id, { assessmentId: a, scale: story.scale, scoreFrom: story.score, aim: story.target, checkIn: plan.check, plan: { moment: plan.moment, instead: plan.instead || first(story.looks), will: plan.will || (story.exercises[Math.min(pick, story.exercises.length - 1)]?.title ?? ""), see: plan.see, say: plan.say, who: plan.who, ask: plan.ask, hard: plan.hard, then: plan.then } });
      setPlanSaved(r.ok ? "Saved. It now shows on the coachee's page." : r.error ?? "Could not save.");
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

  // Everything the coachee has, for the Combination Explainer and the summary tiles.
  const poolItems: PoolItem[] = useMemo(() => {
    const out: PoolItem[] = [];
    for (const [aid, sc] of Object.entries(scoreSet)) for (const [name, score] of Object.entries(sc)) {
      const it = itemFor({ assessmentId: aid, scale: name, score });
      if (it) out.push({ assessmentId: aid, assessment: it.assessment, scale: name, score, zone: it.zone, kind: it.kind, depth: nodeFor(aid, name)?.depth ?? 1 });
    }
    return out;
  }, [scoreSet]);
  const startPick = useMemo(() => {
    const has = (aid: string, s: string) => poolItems.some((p) => p.assessmentId === aid && p.scale === s);
    const c = combos.find((x) => has(x.a[0], x.a[1]) && has(x.b[0], x.b[1]));
    if (c) return [keyOf(c.a[0], c.a[1]), keyOf(c.b[0], c.b[1])];
    return standing.filter((r) => r.depth === 1).slice(0, 2).map((r) => keyOf(a, r.name));
  }, [poolItems, combos, standing, a]);
  const tiles = useMemo(() => {
    const tops = all.filter((r) => r.depth === 1 && r.score !== null).map((r) => itemFor({ assessmentId: a, scale: r.name, score: r.score! })).filter((x) => !!x);
    return {
      strong: tops.filter((i) => i!.zone !== "mid" && (i!.kind === "strength" || i!.kind === "settled")).length,
      watch: tops.filter((i) => i!.zone !== "mid" && (i!.kind === "watch" || i!.kind === "gap")).length,
      style: tops.filter((i) => i!.zone !== "mid" && i!.kind === "style").length,
    };
  }, [all, a]);
  const family = cur ? (cur.parent ? all.find((r) => r.name === cur.parent) : cur) : undefined;
  const partsOf = family ? all.filter((r) => r.parent === family.name && r.score !== null) : [];
  const focusBar = scored.length ? (
    <div className="rx-focus panel">
      <span className="rx-lab">Working on</span>
      <div className="rx-pick">
        {topStanding.map((r) => <button type="button" key={r.name} className={r.name === family?.name ? "on" : ""} onClick={() => setFocus(r.name)}>{r.name}</button>)}
      </div>
      {partsOf.length ? (
        <>
          <span className="rx-lab">Parts of {family!.name} <small>(subscales: smaller levers)</small></span>
          <div className="rx-pick sub">
            {family!.score !== null ? <button type="button" className={cur?.name === family!.name ? "on" : ""} onClick={() => setFocus(family!.name)}>{family!.name} overall</button> : null}
            {partsOf.map((r) => <button type="button" key={r.name} className={r.name === current ? "on" : ""} onClick={() => setFocus(r.name)}>{r.name}</button>)}
          </div>
        </>
      ) : null}
    </div>
  ) : null;
  const stepLayer = STEPS[step]!.layer;
  const hereStage = model.stages.find((st) => st.layer === stepLayer);

  const impactStrip = story ? (
    <div className="rx-impact">
      <p className="rx-note" style={{ gridColumn: "1 / -1", margin: "0 0 6px" }}>How far each area could move if you reach your aim, in points out of 100. A way to talk it through, not a prediction.</p>
      {story.domains.map((d) => (
        <div key={d.id} className={`rx-itile ${levelClass(d.then)}`}>
          <span>{d.label}</span>
          <b>{d.delta === 0 ? "–" : `${d.delta > 0 ? "▲ " : "▼ "}${Math.abs(d.delta)}`}</b>
          <small>{d.nowLabel}{d.delta !== 0 ? ` → ${d.thenLabel}` : ""}</small>
        </div>
      ))}
    </div>
  ) : null;


  const bar = (r: (typeof all)[number]) => (
    <span className="rx-track"><i className="z1" /><i className="z2" /><i className="z3" />{r.p !== null ? <em style={{ left: `${r.p * 100}%` }} className={r.zone ?? ""}>{r.score}</em> : null}</span>
  );

  return (
    <div className={`rx ${present ? "present" : ""}`} ref={top}>
      {present ? <button type="button" className="rx-exit" onClick={() => setPresent(false)}>Exit presenting</button> : <button type="button" className="rx-presentbtn" onClick={() => setPresent(true)}>Present to coachee</button>}
      <div className="rx-top panel coach-only">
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

      {/* The coaching model is always visible, with the part we are in lit up. */}
      <div className="rx-rail" aria-label={`${model.name}: where we are`}>
        <div className="rx-rail-name"><b>{model.name}</b>{hereStage ? <span>You are here: {hereStage.label}</span> : <span>You are here: {LAYERS.find(([i]) => i === stepLayer)![1]}</span>}</div>
        <div className="rx-rail-cols">
          {LAYERS.map(([id, label]) => {
            const sts = model.stages.filter((st) => st.layer === id);
            return (
              <div key={id} className={`rx-rail-col ${stepLayer === id ? "on" : ""}`}>
                <span className="rx-rail-layer">{label}</span>
                <div>{model.stages.length ? (sts.length ? sts.map((st) => <em key={st.id}>{st.label}</em>) : <em className="none">built in</em>) : <em>{label}</em>}</div>
              </div>
            );
          })}
        </div>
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
            <div className="rx-tiles">
              <div className="good"><b>{tiles.strong}</b><span>Strengths</span></div>
              <div className="bad"><b>{tiles.watch}</b><span>Watch-outs</span></div>
              <div className="plain"><b>{tiles.style}</b><span>Styles</span></div>
            </div>
            <h2>{plugin.name}</h2>
            <p className="rx-sub">Scales are the main bars. Tap the arrow to see the subscales inside a scale: they explain it, and each moves work life less than the scale does.</p>
            <div className="rx-chart">
              {visible.map((r) => (
                <div key={r.name} className={`rx-line d${Math.min(r.depth, 3)} ${r.depth > 1 ? "sub" : ""}`}>
                  {r.kids.length ? <button type="button" className="rx-arrow" aria-label={open.has(r.name) ? `Hide ${r.name} detail` : `Show ${r.name} detail`} aria-expanded={open.has(r.name)} onClick={() => toggle(r.name)}>{open.has(r.name) ? "▾" : "▸"}</button> : <span className="rx-arrow" />}
                  {r.group ? (
                    <button type="button" className="rx-grouphead" onClick={() => toggle(r.name)}><Tip text={tipFor(r.name)}>{r.name}</Tip> <em>{r.kids.length} scales</em></button>
                  ) : enter ? (
                    <label className="rx-enterrow"><span className="rx-name"><Tip text={tipFor(r.name)}>{r.name}</Tip></span><input type="range" min={r.min} max={r.max} value={r.score ?? r.min} onChange={(e) => setScores({ ...scores, [r.name]: Number(e.target.value) })} /><b>{r.score ?? "-"}</b></label>
                  ) : (
                    <button type="button" className={`rx-row ${r.score === null ? "off" : ""}`} onClick={() => r.score !== null && choose(r.name, 3)} disabled={r.score === null}>
                      <span className="rx-name"><Tip text={tipFor(r.name)}>{r.name}</Tip></span>{bar(r)}
                    </button>
                  )}
                </div>
              ))}
              <div className="rx-axis2"><span>Lower</span><span>Middle</span><span>Upper</span></div>
            </div>
            <div className="rx-actions coach-only">
              <button type="button" className="rx-link" onClick={() => setEnter((v) => !v)}>{enter ? "Done entering" : "Enter or change results"}</button>
              {enter && coachee ? <button type="button" className="btn" disabled={saving} onClick={saveScores}>{saving ? "Saving…" : "Save these scores"}</button> : null}
              {saved ? <span className="rx-note">{saved}</span> : null}
            </div>
          </div>
          <aside className="panel rx-side coach-only">
            <h3>Start here</h3>
            <ol className="rx-icons">
              <li><i>1</i>Ask what they notice first.</li>
              <li><i>2</i>Pick one or two scales for their goal.</li>
              <li><i>3</i>Move a score. See what changes.</li>
            </ol>
            {report.patterns.length ? <div className="rx-pattern"><b>{report.patterns[0]!.title}</b><p>{first(report.patterns[0]!.why)}</p></div> : null}
            <p className="rx-note">Tendencies, not ability. Let them say what fits.</p>
          </aside>
        </div>
      ) : null}

      {/* 2. Stands out */}
      {step === 1 ? (
        <div>
          <div className="rx-cards">
            {(topStanding.some((r) => r.zone !== "mid") ? topStanding.filter((r) => r.zone !== "mid") : topStanding).slice(0, 6).map((r) => {
              const tag = tagFor(r.curve, r.zone!);
              const st = buildStory({ assessmentId: a, scale: r.name, score: r.score!, modelId: m, role });
              const stage = stageTag(r.name);
              return (
                <button type="button" key={r.name} className={`rx-card ${tag.tone}`} onClick={() => choose(r.name, 3)}>
                  <Ring p={r.p!} score={r.score!} tone={toneOf(r.curve, r.zone)} size={72} />
                  <div>
                    <span className={`rx-tag ${tag.tone}`}>{tag.text}</span><span className="rx-kind">Scale</span>
                    <h3><Tip text={tipFor(r.name)}>{r.name}</Tip></h3>
                    <p>{first(st.looks)}</p>
                    {drivers(r.name).length ? <span className="rx-drv">Driven by: {drivers(r.name).map((d) => `${d.name} (${d.zone})`).join(", ")}</span> : null}
                    {stage ? <span className="rx-stage">{stage}</span> : null}
                  </div>
                </button>
              );
            })}
          </div>

          {combos.length ? (
            <div className="panel">
              <h2>Combinations that stand out</h2>
              <div className="rx-combos">
                {combos.map((c) => (
                  <div className="rx-combo" key={c.id}>
                    <div className="rx-pair2"><span>{c.a[1]} <em>{c.a[2]}</em></span><i>+</i><span>{c.b[1]} <em>{c.b[2]}</em></span></div>
                    <h3>{c.title}</h3>
                    <p>{first(c.tells)}</p>
                    <details className="coach-only"><summary>How it plays out · how to coach it</summary><p>{c.plays}</p><p><b>Coach:</b> {c.coach}</p></details>
                    <p className="ask coach-only">“{c.ask}”</p>
                  </div>
                ))}
              </div>
              <button type="button" className="btn" onClick={() => go(2)}>Try your own combination →</button>
            </div>
          ) : <div className="panel"><button type="button" className="btn" onClick={() => go(2)}>Combine any scales →</button></div>}

          {coachee ? (
            <div className="panel coach-only">
              <h2>All the data, side by side</h2>
              <p className="rx-note">Assessments and the pre-coaching questionnaire, by theme. Where they agree it is a finding. Where they disagree, ask.</p>
              <div className="rx-wholegrid">
                {whole.length ? whole.slice(0, 8).map((t) => (
                  <div className={`rx-whole ${t.verdict}`} key={t.theme}>
                    <h3>{t.label}</h3>
                    {t.note ? <p className="rx-wnote">{first(t.note)}</p> : null}
                    <div className="rx-ev">
                      {t.strengths.slice(0, 3).map((e, i) => <span key={`s${i}`} className="good" title={e.assessment}>{e.scale}</span>)}
                      {t.watch.slice(0, 3).map((e, i) => <span key={`w${i}`} className="warn" title={e.assessment}>{e.scale}</span>)}
                      {t.style.slice(0, 2).map((e, i) => <span key={`y${i}`} className="plain" title={e.assessment}>{e.scale}</span>)}
                    </div>
                  </div>
                )) : <p className="rx-note">Add more results and the needs analysis to see how they line up.</p>}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* 3. Combine */}
      {step === 2 ? <CombinationExplainer pool={poolItems} start={startPick} /> : null}

      {/* 4. Explore */}
      {(step === 3 || step === 4 || step === 5) ? focusBar : null}
      {step === 3 && story && cur ? (
        <div>
          <div className="rx-grid">
            <div className="panel rx-main">
              <div className="rx-hero">
                <Ring p={(cur.score! - cur.min) / (cur.max - cur.min)} score={cur.score!} tone={toneOf(cur.curve, cur.zone)} size={96} />
                <div>
                  <h2><Tip text={tipFor(cur.name)}>{cur.name}</Tip></h2>
                  {cur.parent ? <span className="rx-subbadge">Subscale of {cur.parent}: a smaller lever (about half the effect of the scale itself)</span> : <span className="rx-kind">Scale</span>}
                  <Tip text={story.moveNote}><span className={`rx-movechip ${story.move}`}>{MOVE_LABEL[story.move]}</span></Tip>
                  <p className="rx-looks1">{first(story.looks)}</p>
                </div>
              </div>
              <div className="rx-slide">
                <div className="rx-slide-top"><span>{story.curve === "preference" ? "Preference" : "Now"} <b>{cur.score}</b></span><span>{story.curve === "preference" ? "Lean on it" : "Aim"} <b>{target}</b></span></div>
                <div className="rx-slider">
                  <i className="mark" style={{ left: `${((cur.score! - cur.min) / (cur.max - cur.min)) * 100}%` }} title="Where you are now" />
                  <input type="range" min={cur.min} max={cur.max} value={target} aria-label={`Aim for ${cur.name}`} onChange={(e) => setCustom({ ...custom, [cur.name]: Number(e.target.value) })} />
                </div>
                <div className="rx-slide-ends"><span>Lower</span><span>Higher</span></div>
                <div className="rx-quick">
                  <button type="button" onClick={() => setCustom({ ...custom, [cur.name]: cur.score! })}>Where I am</button>
                  <button type="button" onClick={() => setCustom({ ...custom, [cur.name]: defaultTarget(cur.curve, cur.min, cur.max, cur.score!) })}>{story.curve === "preference" ? "Balanced use" : "Suggested aim"}</button>
                </div>
              </div>
              <div className="rx-three">
                <div className="best"><i>✓</i><b>At its best</b><p>{first(story.card.best)}</p></div>
                <div className="cost"><i>!</i><b>{story.curve === "preference" ? "When it strains" : "When it costs"}</b><p>{first(story.card.costs)}</p></div>
                <div className="chg"><i>→</i><b>{story.direction === "hold" ? "As it stands" : "If we move it"}</b><p>{first(story.card.change)}</p></div>
              </div>
              {story.inRole.length ? (
                <details className="rx-inrole" open>
                  <summary>Where this shows up for a {level!.name.toLowerCase()}</summary>
                  <div className="rx-moments2">{story.inRole.map((t, i) => <div key={t}><i>{i + 1}</i><span>{t}</span></div>)}</div>
                </details>
              ) : <p className="rx-note">Set the job level to see where this shows up in their week.</p>}

              <div className="rx-ai coach-only">
                <h3>Explain this to me</h3>
                {!coachee ? <p className="rx-note">On a coachee&apos;s walkthrough, AI explains this result using their job level, goal, questionnaire and other assessments. 1 credit.</p>
                  : aiState && aiState !== "loading" && !("error" in aiState) ? (
                    <div className="rx-ai-out">
                      <p>{aiState.explain}</p>
                      {aiState.connects ? <p><b>Links to their other results:</b> {aiState.connects}</p> : null}
                      {aiState.ask.length ? <><b>Ask</b><ul>{aiState.ask.map((q) => <li key={q}>{q}</li>)}</ul></> : null}
                      {aiState.try ? <p><b>Try this week:</b> {aiState.try}</p> : null}
                      <p className="rx-note">AI-written. Check it against what you know.</p>
                    </div>
                  ) : (
                    <>
                      {aiState && aiState !== "loading" && "error" in aiState ? <p className="rx-err">{aiState.error}</p> : null}
                      <button type="button" className="btn" disabled={aiState === "loading" || outOfCredits} onClick={runExplain}>{aiState === "loading" ? "Writing…" : "Explain this to me · 1 credit"}</button>
                      {outOfCredits ? <p className="rx-err">Out of credits. <Link href="/billing">Top up</Link> to use AI.</p> : null}
                    </>
                  )}
              </div>
            </div>
            <aside className="panel rx-side">
              <h3>{pressure && story.pressured ? "Under pressure" : "What it changes"}</h3>
              {story.pressured ? (
                <div className="rx-toggle" role="group" aria-label="Normal days or under pressure">
                  <button type="button" className={!pressure ? "on" : ""} onClick={() => setPressure(false)}>Normal days</button>
                  <button type="button" className={pressure ? "on" : ""} onClick={() => setPressure(true)}>Under pressure</button>
                </div>
              ) : null}
              {(pressure && story.pressured ? story.pressured : story.domains).map((d) => (
                <div className="rx-meter" key={d.id}>
                  <div className="rx-meter-top"><Tip text={d.hint}>{d.label}</Tip><span className={d.delta > 0 ? "up" : d.delta < 0 ? "down" : ""}>{d.delta > 0 ? `▲ ${d.delta} better` : d.delta < 0 ? `▼ ${-d.delta} worse` : "no change"}</span></div>
                  <div className="rx-bar"><i className="now" style={{ width: `${d.now}%` }} /><i className={`then ${levelClass(d.then)}`} style={{ width: `${d.then}%` }} /></div>
                  <div className="rx-meter-lab"><span>{d.nowLabel}</span>{d.delta !== 0 ? <span>→ {d.thenLabel}</span> : null}</div>
                </div>
              ))}
              <p className="rx-note">Grey bar: where this area is now{pressure && story.pressured ? " (under pressure)" : ""}. Coloured bar: where it would be at your aim. The number is the change in points out of 100. Green ▲ is better, red ▼ is worse. A way to talk it through, not a prediction.</p>
            </aside>
          </div>
        </div>
      ) : null}

      {/* 5. Develop */}
      {step === 4 && story ? (
        <div>
          <div className="panel">
            <h2>If {story.scale} {story.curve === "preference" ? "is used on purpose" : story.direction === "down" ? "eases back" : story.direction === "up" ? "grows" : "stays as it is"}, work life changes like this</h2>
            {impactStrip}
          </div>
          <div className="panel coach-only">
            <h2>How to coach it <Tip text={story.moveNote}><span className={`rx-movechip ${story.move}`}>{MOVE_LABEL[story.move]}</span></Tip></h2>
            <ol className="rx-flow">
              {story.guide.map((g, i) => <li key={g.step}><i>{i + 1}</i><b>{g.step}</b><p>{first(g.text)}</p></li>)}
            </ol>
          </div>
          <div className="rx-grid">
            <div className="panel rx-main coach-only">
              <h2>Running the conversation</h2>
              <p className="rx-sub">About {story.flow.reduce((n, f) => n + f.minutes, 0)} minutes, in {model.name === "Huvoxa four layers" ? "the four layers" : `${model.name} order`}. For each step: ask, listen, leave with.</p>
              <ol className="rx-script">
                {story.flow.map((f, i) => (
                  <li key={f.stageId} className={f.layer}>
                    <div className="rx-script-head"><i>{i + 1}</i><b>{f.label}</b><em>{f.layer}</em><span>{f.minutes} min</span></div>
                    <p className="rx-script-purpose">{f.purpose}</p>
                    <div className="rx-script-rows">
                      <div><span>Ask</span><p>{f.ask}</p>{f.modelPrompt ? <small>{model.name}: “{f.modelPrompt}”</small> : null}</div>
                      <div><span>Listen for</span><p>{f.listen}</p></div>
                      <div><span>Leave with</span><p>{f.capture}</p></div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <aside className="panel rx-side">
              <h3>Try this week</h3>
              {story.exercises.map((e, i) => (
                <button type="button" key={e.title} className={`rx-ex ${pick === i ? "on" : ""}`} onClick={() => setPick(i)}>
                  <span className="rx-ex-top"><b>{e.title}</b><em>{e.minutes} min</em></span>
                  <span>{first(e.how)}</span>
                  {e.inRole ? <span className="rx-where">{e.inRole}</span> : null}
                </button>
              ))}
            </aside>
          </div>
        </div>
      ) : null}

      {/* 6. Commit */}
      {step === 5 && story && chosen ? (
        <div>
          <div className="panel"><h2>The change we are aiming for</h2>{impactStrip}</div>
          <div className="rx-grid">
            <div className="panel rx-main">
              <h2>Make it theirs</h2>
              <p className="rx-note" style={{ margin: "0 0 8px" }}><b>Start with the behaviour.</b> Decide what you will do differently and how you will know it is working. The scale numbers below are only a guide to where you are now and where you aim to be.</p><div className="rx-sum"><div><span>Working on</span><b>{story.scale}</b></div><div><span>{story.curve === "preference" ? "Preference" : "From"}</span><b>{story.score}</b></div><div><span>{story.curve === "preference" ? "Lean on it" : "Aim on the scale"}</span><b>{story.target}</b></div></div>

              <div className="rx-step"><b>1. Pick the moment</b>
                <div className="rx-moments">{moments.map((mo) => <button type="button" key={mo} className={plan.moment === mo ? "on" : ""} onClick={() => setPlan({ ...plan, moment: mo })}>{mo}</button>)}</div>
                <input value={plan.moment} onChange={(e) => setPlan({ ...plan, moment: e.target.value })} placeholder="Or write your own moment" />
              </div>
              <div className="rx-step"><b>2. Say it as a sentence</b>
                <p className="rx-sentence">In <em>{plan.moment || "this moment"}</em>, I will <em>{plan.will || chosen.title.toLowerCase()}</em> instead of <em>{plan.instead || "my usual pattern"}</em>.</p>
                <label>I will<input value={plan.will} onChange={(e) => setPlan({ ...plan, will: e.target.value })} placeholder={chosen.title} /></label>
                <label>Instead of<input value={plan.instead} onChange={(e) => setPlan({ ...plan, instead: e.target.value })} placeholder={first(story.looks)} /></label>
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
                <p className="rx-note">At the check-in: What did you do? What happened? What did others notice? Keep, change or drop?</p>
              </div>
              <button type="button" className="btn ghost" onClick={async () => { try { await navigator.clipboard.writeText(planText); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ } }}>{copied ? "Copied" : "Copy the plan"}</button>
              {coachee ? <button type="button" className="btn" disabled={saving} onClick={savePlan}>{saving ? "Saving…" : "Save this commitment"}</button> : null}
              {planSaved ? <p className="rx-note">{planSaved}</p> : null}
            </div>
            <aside className="panel rx-side">
              <h3>Remember</h3>
              <ol className="rx-icons">
                <li><i>1</i>Review in six to eight weeks.</li>
                <li><i>2</i>{story.move === "stable" ? "The score will not move. Look at behaviour." : "Look at what others notice, not only the score."}</li>
                <li><i>3</i>One scale, one behaviour, one check-in.</li>
              </ol>
            </aside>
          </div>
        </div>
      ) : null}

      {(step === 3 || step === 4 || step === 5) && !story ? <div className="panel"><p>Enter a score for at least one scale on step 1 to continue.</p></div> : null}

      <div className="rx-nav">
        <button type="button" className="btn ghost" disabled={step === 0} onClick={() => go(step - 1)}>Back</button>
        <button type="button" className="btn" disabled={step === STEPS.length - 1} onClick={() => go(step + 1)}>Next: {STEPS[Math.min(step + 1, STEPS.length - 1)]!.title}</button>
      </div>
    </div>
  );
}
