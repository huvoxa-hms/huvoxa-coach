import { DOMAINS, HDS_TEXT, THEME_TEXT, THEME_WEIGHTS, type DomainId, type Exercise } from "./story-data";
import { SCALE_MAP, parseLink, stagesForTheme, themeById, type ThemeId } from "./model-map";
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

export function curveFor(assessmentId: string, scale: string): Curve {
  const first = SCALE_MAP[assessmentId]?.[scale]?.[0];
  if (!first) return "preference";
  const { polarity } = parseLink(first);
  if (polarity === "+") return "more";
  if (polarity === "~") return "preference";
  return assessmentId === "hogan-hds" ? "overplay" : "less";
}

export function weightsFor(assessmentId: string, scale: string): Record<DomainId, number> {
  const out = { relationships: 0, trust: 0, results: 0, calm: 0, growth: 0 } as Record<DomainId, number>;
  for (const l of SCALE_MAP[assessmentId]?.[scale] ?? []) {
    const w = THEME_WEIGHTS[parseLink(l).theme];
    for (const d of DOMAINS) out[d.id] = Math.max(out[d.id], w[d.id]);
  }
  return out;
}

/** How well an area works at a given position (0 to 1) on the scale, 0 to 100. */
export function levelAt(curve: Curve, weight: number, p: number): number {
  const f = curve === "more" ? 0.25 + 0.75 * p : curve === "less" ? 1 - 0.75 * p : curve === "overplay" ? (p <= 0.35 ? 0.7 + 0.3 * (p / 0.35) : 1 - (p - 0.35) / 0.65) : 1;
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
  return score;
}

export type StoryStage = { stageId: string; label: string; layer: Layer; prompt: string; specific: string | null };
export type StoryDomain = { id: DomainId; label: string; hint: string; now: number; then: number; delta: number; nowLabel: string; thenLabel: string };
export type Story = {
  scale: string;
  about: string;
  themes: { id: ThemeId; label: string }[];
  curve: Curve;
  min: number;
  max: number;
  score: number;
  target: number;
  zone: Zone;
  targetZone: Zone;
  /** "down" when the target is below the score, "up" when above, "hold" when equal. */
  direction: "down" | "up" | "hold";
  card: { best: string; costs: string; change: string };
  domains: StoryDomain[] | null;
  exercises: (Exercise & { kind: "grow" | "temper" | "try" })[];
  questions: string[];
  stages: StoryStage[];
};

export function buildStory(input: { assessmentId: string; scale: string; score: number; target?: number; modelId?: string | null }): Story {
  const plugin = getAssessment(input.assessmentId);
  const s = plugin?.scales.find((x) => x.name === input.scale);
  const links = SCALE_MAP[input.assessmentId]?.[input.scale];
  if (!plugin || !s || !links) throw new Error(`No story for ${input.assessmentId}/${input.scale}`);
  const { min, max } = s;
  const span = max - min;
  const curve = curveFor(input.assessmentId, input.scale);
  const target = Math.min(max, Math.max(min, input.target ?? defaultTarget(curve, min, max, input.score)));
  const p = (input.score - min) / span, tp = (target - min) / span;
  const themeIds = [...new Set(links.map((l) => parseLink(l).theme))];
  const main = themeIds[0]!;
  const text = THEME_TEXT[main];
  const hds = input.assessmentId === "hogan-hds" ? HDS_TEXT[input.scale] : undefined;
  const direction = target < input.score ? "down" : target > input.score ? "up" : "hold";

  const card = {
    best: hds?.gift ?? text.gift,
    costs: hds?.cost ?? (curve === "less" ? text.strain : text.strain),
    change: direction === "hold" ? (hds?.shift ?? "Hold the score where it is and look at where it helps and where it strains.") : direction === "down" ? (hds?.shift ?? (curve === "less" ? text.gift : `Less of the strain: ${text.gift.charAt(0).toLowerCase()}${text.gift.slice(1)}`)) : `More of this: ${text.gift.charAt(0).toLowerCase()}${text.gift.slice(1)}`,
  };

  let domains: StoryDomain[] | null = null;
  if (curve !== "preference") {
    const w = weightsFor(input.assessmentId, input.scale);
    domains = DOMAINS.map((d) => {
      const now = levelAt(curve, w[d.id], p), then = levelAt(curve, w[d.id], tp);
      return { id: d.id, label: d.label, hint: d.hint, now, then, delta: then - now, nowLabel: levelLabel(now), thenLabel: levelLabel(then) };
    }).sort((a, b) => w[b.id] - w[a.id]);
  }

  // Exercises: bespoke first when one exists, then the theme's, in the direction the coachee is moving.
  const kind: "grow" | "temper" = direction === "down" || (direction === "hold" && curve !== "more") ? "temper" : "grow";
  const pool = (kind === "temper" ? text.temper : text.grow).map((e) => ({ ...e, kind }));
  const exercises = (hds ? [{ ...hds.try, kind: "try" as const }, ...pool] : curve === "preference" ? [...text.grow.slice(0, 1).map((e) => ({ ...e, kind: "grow" as const })), ...text.temper.slice(0, 1).map((e) => ({ ...e, kind: "temper" as const }))] : pool).slice(0, 3);

  const model = getModel(input.modelId);
  const themeStages = themeIds.flatMap((t) => stagesForTheme(model, t).map((st) => st.id));
  const stages: StoryStage[] = model.stages.length
    ? model.stages.map((st, i) => ({ stageId: st.id, label: st.label, layer: st.layer, prompt: st.prompts[0] ?? st.purpose, specific: themeStages.includes(st.id) ? text.ask[i % text.ask.length]! : null }))
    : (["relationship", "insight", "change", "transfer"] as Layer[]).map((l, i) => ({ stageId: l, label: l[0]!.toUpperCase() + l.slice(1), layer: l, prompt: LAYER_ASK[l], specific: themeById(main)!.layers.includes(l) ? text.ask[i % text.ask.length]! : null }));

  return {
    scale: input.scale,
    about: SCALE_NOTES[input.assessmentId]?.[input.scale] ?? "",
    themes: themeIds.map((id) => ({ id, label: themeById(id)!.label })),
    curve, min, max, score: input.score, target,
    zone: zoneOf(p), targetZone: zoneOf(tp), direction,
    card, domains, exercises, questions: text.ask, stages,
  };
}

const LAYER_ASK: Record<Layer, string> = {
  relationship: "What do you want from this conversation, and how should I work with you on it?",
  insight: "What do you notice in these results, and what rings true?",
  change: "What is one thing you could try differently this month?",
  transfer: "How will you keep it going, and who will notice?",
};
