import { DOMAINS, HDS_TEXT, THEME_TEXT, THEME_WEIGHTS, type DomainId, type Exercise } from "./story-data";
import { parseLink, stagesForTheme, themeById, type ThemeId } from "./model-map";
import { linksFor } from "./links";
import { nodeFor, type Move } from "./tree";
import { getJobLevel } from "@/lib/model/job-levels";
import { SCALE_NOTES } from "./scale-notes";
import { getAssessment } from "./registry";
import { getModel } from "@/lib/model/coaching-models";
import type { Layer } from "@/lib/model/layers";

/**
 * The story behind one scale: what it looks like, what it does to the five areas of work life, what happens if the
 * coachee moves it, and what to do about it in coaching. Pure functions, so the same logic drives the page and the tests.
 *
 * The impact meters are a teaching model, not a measurement. Each scale gets a curve:
 *   overplay    a strength that costs more once it is pushed (the Hogan derailers)
 *   less        less is better (anxiety, avoiding, reactive tendencies)
 *   more        more is better (a competency)
 *   preference  neither good nor bad: no meters, only when it helps and when it strains
 * and each area gets a weight from the themes the scale feeds (story-data.ts). The page says this is illustrative.
 */

export type Curve = "overplay" | "less" | "more" | "preference";
export type Zone = "high" | "mid" | "low";

export function moveOf(assessmentId: string, scale: string): Move {
  return nodeFor(assessmentId, scale)?.move ?? "slow";
}

export function curveFor(assessmentId: string, scale: string): Curve {
  // A stable preference does not move, so it never gets a "more is better" curve: it gets the balance dial.
  if (moveOf(assessmentId, scale) === "stable") return "preference";
  const first = linksFor(assessmentId, scale)[0];
  if (!first) return "preference";
  const { polarity } = parseLink(first);
  if (polarity === "+") return "more";
  if (polarity === "~") return "preference";
  return assessmentId === "hogan-hds" ? "overplay" : "less";
}

/** A subscale is one part of a scale, so on its own it moves work life less than the scale does. */
export const depthFactor = (assessmentId: string, scale: string) => {
  const d = nodeFor(assessmentId, scale)?.depth ?? 1;
  return d <= 1 ? 1 : d === 2 ? 0.55 : 0.4;
};

export function weightsFor(assessmentId: string, scale: string): Record<DomainId, number> {
  const out = { relationships: 0, trust: 0, results: 0, calm: 0, growth: 0 } as Record<DomainId, number>;
  for (const l of linksFor(assessmentId, scale)) {
    const w = THEME_WEIGHTS[parseLink(l).theme];
    for (const d of DOMAINS) out[d.id] = Math.max(out[d.id], w[d.id]);
  }
  const f = depthFactor(assessmentId, scale);
  for (const d of DOMAINS) out[d.id] *= f;
  return out;
}

/** How well an area works at a given position (0 to 1) on the scale, 0 to 100. */
export function levelAt(curve: Curve, weight: number, p: number): number {
  const f = curve === "more" ? 0.25 + 0.75 * p : curve === "less" ? 1 - 0.75 * p : curve === "overplay" ? (p <= 0.35 ? 0.7 + 0.3 * (p / 0.35) : 1 - (p - 0.35) / 0.65) : 1 - 1.2 * Math.abs(p - 0.5);
  return Math.round(100 * (1 - 0.8 * weight * (1 - f)));
}

export const levelLabel = (n: number) => (n >= 75 ? "Working well" : n >= 55 ? "Mixed" : "Under strain");

export function zoneOf(p: number): Zone { return p >= 0.75 ? "high" : p <= 0.25 ? "low" : "mid"; }

/** A sensible place to aim for the first conversation. Preference scales stay where they are. */
export function defaultTarget(curve: Curve, min: number, max: number, score: number): number {
  const at = (p: number) => Math.round(min + p * (max - min));
  if (curve === "overplay") return Math.min(score, at(0.35));
  if (curve === "less") return Math.min(score, at(0.3));
  if (curve === "more") return Math.max(score, at(0.7));
  // A preference does not move. The dial is how hard they lean on it: ease off at the extremes, stay put in the middle.
  const p = (score - min) / (max - min);
  return p > 0.65 ? at(0.6) : p < 0.35 ? at(0.4) : score;
}

/** Under pressure people lean harder on what they prefer: the working position moves outward, and for overplayed scales upward. */
export function underPressure(curve: Curve, p: number): number {
  if (curve === "overplay") return Math.min(1, p + 0.2);
  if (curve === "preference") return p >= 0.5 ? Math.min(1, p + 0.2) : Math.max(0, p - 0.2);
  return p;
}

export type StoryStage = { stageId: string; label: string; layer: Layer; prompt: string; specific: string | null };
export type StoryDomain = { id: DomainId; label: string; hint: string; now: number; then: number; delta: number; nowLabel: string; thenLabel: string };
export type FlowStep = { stageId: string; label: string; layer: Layer; purpose: string; ask: string; modelPrompt: string; listen: string; capture: string; minutes: number };
export type Role = { level?: string | null; title?: string | null } | null | undefined;
export type Story = {
  scale: string;
  about: string;
  themes: { id: ThemeId; label: string }[];
  curve: Curve;
  move: Move;
  /** One plain sentence on whether and how this scale can move. */
  moveNote: string;
  min: number;
  max: number;
  score: number;
  target: number;
  zone: Zone;
  targetZone: Zone;
  /** "down" when the target is below the score, "up" when above, "hold" when equal. */
  direction: "down" | "up" | "hold";
  /** What it tends to look like at work at this level of the scale. */
  looks: string;
  /** The other end of the scale, for contrast. */
  opposite: string;
  card: { best: string; costs: string; change: string };
  domains: StoryDomain[];
  /** Domains as they stand when the coachee is under pressure (overplay and preference scales only). */
  pressured: StoryDomain[] | null;
  /** Where this shows up for this coachee's job level. Empty without a job level. */
  inRole: string[];
  /** How to coach this scale: four short steps. */
  guide: { step: string; text: string }[];
  exercises: (Exercise & { kind: "grow" | "temper" | "try"; inRole?: string })[];
  questions: string[];
  stages: StoryStage[];
  /** A practical script for the session: what to ask, what to listen for, what to leave with, stage by stage. */
  flow: FlowStep[];
  depth: number;
  parent: string | null;
};

const MOVE_NOTE: Record<Move, string> = {
  stable: "A preference. It will not change, so do not aim at the score. What changes is how deliberately it is used, and what happens under pressure.",
  slow: "A trait. It moves slowly, if at all, so aim at the behaviour others see, not at the score.",
  trainable: "A skill or habit. It moves with practice, so a target is realistic. Re-measure in six to eight weeks.",
};

const lc = (t: string) => (t ? t.charAt(0).toLowerCase() + t.slice(1) : t);

export function buildStory(input: { assessmentId: string; scale: string; score: number; target?: number; modelId?: string | null; role?: Role; pressure?: boolean }): Story {
  const plugin = getAssessment(input.assessmentId);
  const s = plugin?.scales.find((x) => x.name === input.scale);
  const links = linksFor(input.assessmentId, input.scale);
  if (!plugin || !s || !links.length) throw new Error(`No story for ${input.assessmentId}/${input.scale}`);
  const node = nodeFor(input.assessmentId, input.scale);
  const { min, max } = s;
  const span = max - min;
  const curve = curveFor(input.assessmentId, input.scale);
  const move = moveOf(input.assessmentId, input.scale);
  const target = Math.min(max, Math.max(min, input.target ?? defaultTarget(curve, min, max, input.score)));
  const p = (input.score - min) / span, tp = (target - min) / span;
  const themeIds = [...new Set(links.map((l) => parseLink(l).theme))];
  const main = themeIds[0]!;
  const text = THEME_TEXT[main];
  const hds = input.assessmentId === "hogan-hds" && !node?.parent ? HDS_TEXT[input.scale] : undefined;
  const direction = target < input.score ? "down" : target > input.score ? "up" : "hold";
  const zone = zoneOf(p);
  const looks = zone === "high" ? node?.high || text.gift : zone === "low" ? node?.low || text.gap : `Between the two ends: ${lc(node?.high ?? text.gift)} Or on other days: ${lc(node?.low ?? text.gap)}`;
  const opposite = zone === "high" ? node?.low ?? text.gap : node?.high ?? text.gift;

  const card = {
    best: hds?.gift ?? (curve === "less" ? text.gift : node?.high && zone !== "low" ? node.high.split(/(?<=\.)\s/)[0]! : text.gift),
    costs: hds?.cost ?? (node?.high && zone === "high" && curve !== "more" ? node.high.split(/(?<=\.)\s/).slice(1).join(" ") || text.strain : text.strain),
    change: direction === "hold" ? (hds?.shift ?? "Hold the score where it is and look at where it helps and where it strains.") : direction === "down" ? (hds?.shift ?? (curve === "less" ? text.gift : `Less of the strain: ${lc(text.gift)}`)) : `More of this: ${lc(text.gift)}`,
  };

  const build = (from: number): StoryDomain[] => {
    const w = weightsFor(input.assessmentId, input.scale);
    return DOMAINS.map((d) => {
      const now = levelAt(curve, w[d.id], from), then = levelAt(curve, w[d.id], tp);
      return { id: d.id, label: d.label, hint: d.hint, now, then, delta: then - now, nowLabel: levelLabel(now), thenLabel: levelLabel(then) };
    }).sort((a, b) => w[b.id] - w[a.id]);
  };
  const domains = build(p);
  const pressured = curve === "overplay" || curve === "preference" ? build(underPressure(curve, p)) : null;

  // Where it shows up, in this coachee's own week.
  const level = getJobLevel(input.role?.level);
  const moments = level?.moments ?? [];
  const first = (t: string) => t.split(/(?<=\.)\s/)[0]!;
  const cues = zone === "low"
    ? ["Notice where you hold back, and what you say instead.", "Notice what you put off starting here.", "Notice who you could ask for help."]
    : ["Notice who speaks and who goes quiet.", "Notice your first reaction when someone disagrees.", "Notice what you do when the plan changes at short notice."];
  const inRole = moments.slice(0, 3).map((m, i) => `In ${m}, this can look like this: ${lc(first(zone === "low" ? node?.low ?? text.gap : node?.high ?? text.gift))} ${cues[i % cues.length]}`);

  // Exercises: bespoke first when one exists, then the theme's, in the direction the coachee is moving.
  const kind: "grow" | "temper" = direction === "down" || (direction === "hold" && curve !== "more") ? "temper" : "grow";
  const pool = (kind === "temper" ? text.temper : text.grow).map((e) => ({ ...e, kind }));
  const base = (hds ? [{ ...hds.try, kind: "try" as const }, ...pool] : curve === "preference" ? [...text.grow.slice(0, 1).map((e) => ({ ...e, kind: "grow" as const })), ...text.temper.slice(0, 1).map((e) => ({ ...e, kind: "temper" as const }))] : pool).slice(0, 3);
  const exercises = base.map((e, i) => ({ ...e, inRole: moments[i] ? `Try it first in ${moments[i]}.` : undefined }));

  const questions = [
    ...(moments[0] ? [`Think of ${moments[0]}. When did "${input.scale}" last help you there, and when did it get in the way?`] : []),
    ...(zone === "high" && node?.high ? [`This says: "${node.high.split(/(?<=\.)\s/)[0]}" How true is that, and who would say so?`] : zone === "low" && node?.low ? [`This says: "${node.low.split(/(?<=\.)\s/)[0]}" What do you make of that?`] : []),
    ...text.ask,
  ];

  const where = zone === "high" ? "high" : zone === "low" ? "low" : "in the middle";
  const guide = [
    { step: "Start with the person", text: `Ask what they make of being ${where} on ${input.scale}. ${move === "stable" ? "Treat it as a preference, never as a flaw." : "Let them say what rings true before you add anything."}` },
    { step: "Find the moment", text: moments[0] ? `Anchor it in a real situation: ${moments[0]}. Ask what they did, what happened, and what they would repeat or change.` : "Anchor it in a real situation from the last two weeks. Ask what they did, what happened, and what they would repeat or change." },
    { step: move === "stable" ? "Coach the use, not the score" : move === "slow" ? "Aim at behaviour" : "Set a target and practise", text: move === "stable" ? `Do not try to move the score. Agree when to use it on purpose, when to borrow the other end (${lc(opposite)}), and what to do when pressure pushes them further into it.` : move === "slow" ? `The score will barely move. Pick one visible behaviour that offsets it, such as ${lc(base[0]?.title ?? "one small habit")}, and agree what others would notice.` : `Agree a realistic target (${target}) and a small repeated practice: ${lc(base[0]?.title ?? "one small habit")}. Re-measure in six to eight weeks.` },
    { step: "Watch for", text: curve === "overplay" ? "It gets worse under stress. Name the early signs and agree what they will do when they see them." : curve === "preference" ? "Pressure pushes people further into their preference. Ask what that looks like for them and who feels it first." : curve === "less" ? "Avoid framing it as a weakness. Look for what it is protecting them from." : "Do not stack too much. One scale, one behaviour, one check-in." },
  ];

  const model = getModel(input.modelId);

  // The session script. One step per stage of the chosen model (or per layer), each with what to ask, listen for and capture.
  const m0 = moments[0] ?? "a recent situation at work";
  const strengthLike = curve === "more" && zone === "high";
  const layerPlan: Record<Layer, { ask: string; listen: string; capture: string; minutes: number }> = {
    relationship: { ask: `We have your ${input.scale} result here. What would you like to get out of looking at it today?`, listen: "Do they want to look at it? Any defensiveness, or curiosity?", capture: "Their own goal for this conversation, in a sentence.", minutes: 5 },
    insight: { ask: `This says: "${first(looks)}" What fits for you, and what does not? Think of ${m0}: what happened there?`, listen: strengthLike ? "Do they own it as a strength, or take it for granted?" : zone === "high" ? "Do they recognise it, or explain it away? Who would they say sees it?" : "Do they see the gap, or call it a choice? What are they protecting?", capture: "One real example, in their words.", minutes: 10 },
    change: { ask: `What could you do differently in ${m0}? One option: ${lc(base[0]?.title ?? "one small step")}.`, listen: "A specific moment and action, not a general wish.", capture: `One behaviour to try this week${base[0] ? `: ${lc(base[0].title)}` : ""}.`, minutes: 10 },
    transfer: { ask: "Who will notice, and when shall we look at this again?", listen: "Who they name, and whether the date is realistic.", capture: "Check-in date, and what working would look like.", minutes: 5 },
  };
  const steps = model.stages.length ? model.stages : (["relationship", "insight", "change", "transfer"] as Layer[]).map((l) => ({ id: l, label: l[0]!.toUpperCase() + l.slice(1), layer: l, purpose: LAYER_ASK[l], prompts: [] as string[] }));
  const seen = new Set<Layer>();
  const flow: FlowStep[] = steps.map((st) => {
    const plan = layerPlan[st.layer];
    const firstInLayer = !seen.has(st.layer);
    seen.add(st.layer);
    return {
      stageId: st.id, label: st.label, layer: st.layer, purpose: st.purpose,
      ask: firstInLayer ? plan.ask : st.prompts[0] ?? plan.ask, modelPrompt: firstInLayer ? st.prompts[0] ?? "" : "",
      listen: plan.listen, capture: plan.capture, minutes: firstInLayer ? plan.minutes : 3,
    };
  });
  const themeStages = themeIds.flatMap((t) => stagesForTheme(model, t).map((st) => st.id));
  const stages: StoryStage[] = model.stages.length
    ? model.stages.map((st, i) => ({ stageId: st.id, label: st.label, layer: st.layer, prompt: st.prompts[0] ?? st.purpose, specific: themeStages.includes(st.id) ? questions[i % questions.length]! : null }))
    : (["relationship", "insight", "change", "transfer"] as Layer[]).map((l, i) => ({ stageId: l, label: l[0]!.toUpperCase() + l.slice(1), layer: l, prompt: LAYER_ASK[l], specific: themeById(main)!.layers.includes(l) ? questions[i % questions.length]! : null }));

  return {
    scale: input.scale,
    about: node?.about || SCALE_NOTES[input.assessmentId]?.[input.scale] || "",
    themes: themeIds.map((id) => ({ id, label: themeById(id)!.label })),
    curve, move, moveNote: MOVE_NOTE[move], min, max, score: input.score, target,
    zone, targetZone: zoneOf(tp), direction, looks, opposite,
    card, domains, pressured, inRole, guide, exercises, questions, stages, flow, depth: node?.depth ?? 1, parent: node?.parent ?? null,
  };
}

const LAYER_ASK: Record<Layer, string> = {
  relationship: "What do you want from this conversation, and how should I work with you on it?",
  insight: "What do you notice in these results, and what rings true?",
  change: "What is one thing you could try differently this month?",
  transfer: "How will you keep it going, and who will notice?",
};
