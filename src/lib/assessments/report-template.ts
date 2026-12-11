import { CATALOGUE, catalogueItem } from "./catalogue";
import { SCALE_NOTES } from "./scale-notes";
import { getAssessment, interpret } from "./registry";
import { requiredScales } from "./types";
import { SCALE_MAP, THEMES, parseLink, stagesForTheme, themeById, type Polarity, type ThemeId } from "./model-map";
import { getModel } from "@/lib/model/coaching-models";
import { CHECKPOINTS, LAYERS, LAYER_LABEL, type Layer } from "@/lib/model/layers";

/**
 * Coaching report template: one flow for every assessment (18) and every model (6), so 108 reports from one builder.
 *
 * The flow never changes:
 *   1. Results at a glance       the coachee's own scores, banded against the scale's range
 *   2. Foundation: four layers   Relationship, Insight, Change, Transfer. Always present, whatever the model
 *   3. Through the model         the model's stages, each holding the scales that land there. Skipped for the plain four-layer model
 *   4. Where to start            up to three conversation starters picked from the results
 *   5. Plan                      the model's closing stage turned into a commitment form
 *   6. Coach notes               what the tool is and is not, and the report's evidence status
 *
 * What changes is the content: the scores, the scales that land in each layer and stage (model-map.ts), the questions
 * (polarity-aware), and any score pairs that matter for that tool (FIRO-B expressed vs wanted, Birkman usual vs needs).
 *
 * "No evidence = no interpretation": nothing here explains what a score means. The text is questions and neutral
 * descriptions of where a score sits. Approved framework statements, when the plugin has them, are added as they are.
 */

export type Band = "high" | "mid" | "low" | "none";

export type ScaleReading = {
  scale: string;
  score: number | null;
  min: number;
  max: number;
  /** 0 to 100 for the bar. */
  pct: number | null;
  band: Band;
  polarity: Polarity;
  theme: ThemeId;
  themeLabel: string;
  question: string;
  /** What the scale looks at, in plain words. */
  about: string;
};

export type LayerSection = { layer: Layer; label: string; purpose: string; useOfThisTool: string; checkpoints: string[]; scales: ScaleReading[]; emptyNote: string | null };
export type StageSection = { stageId: string; label: string; layer: Layer; purpose: string; prompts: string[]; scales: ScaleReading[]; moreCount: number };
export type Focus = { title: string; why: string; question: string; scale: string };
export type Gap = { a: string; b: string; difference: number; note: string };

export type Pattern = { id: string; layer: Layer; title: string; why: string; question: string };

export type CoachingReport = {
  patterns: Pattern[];
  assessment: { id: string; name: string; by: string; category: string; measures: string; use: string };
  model: { id: string; name: string; summary: string };
  coachee: string;
  date: string;
  /** "raw_only" until the plugin's framework is approved; the app then shows scores and questions only. */
  evidence: { mode: "raw_only" | "framework"; note: string; statements: { text: string; scale: string; score: number }[] };
  glance: ScaleReading[];
  missing: string[];
  foundation: LayerSection[];
  lens: StageSection[] | null;
  gaps: Gap[];
  focus: Focus[];
  plan: { title: string; prompts: string[]; fields: string[] };
  coachNotes: string[];
  /** The fixed order of sections, so every report reads the same way. */
  flow: string[];
};

export const REPORT_FLOW = ["Results at a glance", "Foundation: the four layers", "Through the model", "Where to start", "Plan", "Coach notes"];

/** Score pairs worth comparing for a tool. Differences are shown as questions, never as a verdict. */
const PAIRS: Record<string, [string, string, string][]> = {
  "firo-b": [
    ["Expressed Inclusion", "Wanted Inclusion", "How much they include others against how much they want to be included."],
    ["Expressed Control", "Wanted Control", "How much they direct others against how much direction they want."],
    ["Expressed Affection", "Wanted Affection", "How much closeness they offer against how much they want back."],
  ],
  birkman: [
    ["Usual Behavior", "Needs", "How they come across against what they need to stay at their best."],
    ["Needs", "Stress Behavior", "What they need against how they act when it is missing."],
  ],
  lcp: [["Creative Competencies", "Reactive Tendencies", "What they do at their best against what they do when protecting themselves."]],
  eqi: [["Interpersonal", "Stress Management", "How well they connect against how well they hold steady under load."]],
};

/**
 * Combinations of scores that say more than either alone. Each fires only when every condition holds, and is worded as
 * a question to explore, not a finding. Added from coach input; extend per assessment as the coaches review them.
 */
type Cond = [scale: string, band: "high" | "low" | "notHigh" | "notLow"];
const PATTERNS: Record<string, { id: string; when: Cond[]; layer: Layer; title: string; why: string; question: string }[]> = {
  disc: [
    { id: "d-high-i-low", when: [["Dominance", "high"], ["Influence", "low"]], layer: "relationship", title: "Direct and task-first",
      why: "High Dominance with low Influence can leave people feeling pushed or unheard, because the push is not softened by warmth or visible interest in them.",
      question: "How do people close to you experience your directness? What would they say they get from you besides results?" },
    { id: "i-high-s-low", when: [["Influence", "high"], ["Steadiness", "low"]], layer: "relationship", title: "Many connections, quick to move on",
      why: "High Influence with low Steadiness is energising to meet, but relationships can feel thin or inconsistent if follow-up and patience slip.",
      question: "Which relationships need more of your steady attention than they currently get?" },
    { id: "d-high-s-low", when: [["Dominance", "high"], ["Steadiness", "low"]], layer: "relationship", title: "Fast and forceful",
      why: "High Dominance with low Steadiness favours pace and change, and can leave quieter colleagues without time to take part.",
      question: "Who on your team needs more time than you give them, and what happens when they do not get it?" },
    { id: "s-high-d-low", when: [["Steadiness", "high"], ["Dominance", "low"]], layer: "relationship", title: "Supportive but slow to speak up",
      why: "High Steadiness with low Dominance builds trust, and can hold back disagreement that the relationship needs.",
      question: "What have you not said recently that would help the relationship if you did?" },
  ],
};

const REPEAT = "Repeat the assessment, or re-check the same scales, after the coaching engagement to show what moved.";

const LAYER_PURPOSE: Record<Layer, string> = {
  relationship: "Agree how you will work together and what matters.",
  insight: "See the pattern, in the coachee's own words.",
  change: "Choose one or two experiments that matter.",
  transfer: "Make it stick once the sessions end.",
};

const useOfTool = (name: string, layer: Layer) =>
  ({
    relationship: `Use ${name} to agree pace, structure and what the coachee wants from you.`,
    insight: `Walk through the ${name} results and let the coachee say which ones ring true and which surprise them.`,
    change: `Choose one or two ${name} scales to try something different on, and agree how they will notice a change.`,
    transfer: `Decide when to look at the ${name} scales again, who will see the change, and what the coachee will keep doing.`,
  })[layer];

export function bandOf(score: number | null, min: number, max: number): Band {
  if (score === null) return "none";
  const p = (score - min) / (max - min);
  return p >= 0.75 ? "high" : p <= 0.25 ? "low" : "mid";
}

/** Questions are neutral prompts that depend on what a high score means for the theme (polarity) and where the score sits. */
export function questionFor(scale: string, polarity: Polarity, band: Band): string {
  if (band === "none") return `${scale} was not in the results. Ask whether to add it.`;
  if (band === "mid") return `${scale} sits in the middle. What decides which way it goes for you, and when?`;
  if (polarity === "!") {
    return band === "high"
      ? `${scale} is in the upper range. When does it show up under pressure, and what does it cost you or others?`
      : `${scale} is in the lower range. What helps keep it that way, and is there a situation where it still slips through?`;
  }
  if (polarity === "+") {
    return band === "high"
      ? `${scale} is in the upper range. Where does it help you most, and where might you be leaning on it too hard?`
      : `${scale} is in the lower range. Where would more of it help with what you want to change?`;
  }
  return band === "high"
    ? `${scale} is in the upper range. How does that preference help in your role, and where does it get in your way?`
    : `${scale} is in the lower range. How does that preference show up in your work, and who sees things the other way?`;
}

/** Order for display: watch-outs first, then strengths, then the rest; high before low before middle. */
function weight(r: ScaleReading) {
  if (r.band === "none") return -1;
  const by = { high: 3, low: 2, mid: 0 }[r.band];
  const pol = r.polarity === "!" ? (r.band === "high" ? 4 : 0) : r.polarity === "+" ? (r.band === "high" ? 3 : 2) : 1;
  return by + pol;
}

export function buildCoachingReport(input: {
  assessmentId: string;
  modelId?: string | null;
  coachee?: string;
  scores?: Record<string, number>;
  date?: string;
  maxPerStage?: number;
}): CoachingReport {
  const item = catalogueItem(input.assessmentId);
  const plugin = getAssessment(input.assessmentId);
  const links = SCALE_MAP[input.assessmentId];
  if (!item || !plugin || !links) throw new Error(`Assessment "${input.assessmentId}" has no report template`);
  const model = getModel(input.modelId);
  const maxPerStage = input.maxPerStage ?? 6;
  const supplied = input.scores ?? {};

  // Scores can be keyed by scale id or by scale name.
  const scoreOf = (name: string): number | null => {
    const s = plugin.scales.find((x) => x.name === name)!;
    const v = supplied[s.id] ?? supplied[s.name];
    return typeof v === "number" ? v : null;
  };
  const range = (name: string) => plugin.scales.find((x) => x.name === name)!;

  const readings = new Map<string, ScaleReading[]>();
  for (const [scale, raw] of Object.entries(links)) {
    const { min, max } = range(scale);
    const score = scoreOf(scale);
    const band = bandOf(score, min, max);
    readings.set(
      scale,
      raw.map((l) => {
        const { theme, polarity } = parseLink(l);
        return { scale, score, min, max, pct: score === null ? null : Math.round(((score - min) / (max - min)) * 100), band, polarity, theme, themeLabel: themeById(theme)!.label, question: questionFor(scale, polarity, band), about: SCALE_NOTES[input.assessmentId]?.[scale] ?? "" };
      }),
    );
  }
  const glance = requiredScales(plugin).map((s) => readings.get(s.name)![0]!);
  const missing = glance.filter((g) => g.score === null).map((g) => g.scale);
  const all = [...readings.values()].flat();

  const sorted = (rs: ScaleReading[]) => [...rs].sort((a, b) => weight(b) - weight(a));
  const dedupe = (rs: ScaleReading[]) => {
    const seen = new Set<string>();
    return rs.filter((r) => (seen.has(r.scale) ? false : (seen.add(r.scale), true)));
  };

  /** Scales away from the middle are the conversation; middle ones fill in only when fewer than two stand out. */
  const pick = (rs: ScaleReading[]) => {
    const out = rs.filter((r) => r.band === "high" || r.band === "low");
    const hasScores = rs.some((r) => r.band !== "none");
    const rest = rs.filter((r) => r.band === "mid" || (!hasScores && r.band === "none"));
    return out.concat(rest.slice(0, Math.max(0, 2 - out.length)));
  };

  const foundation: LayerSection[] = LAYERS.map((layer) => ({
    layer,
    label: LAYER_LABEL[layer],
    purpose: LAYER_PURPOSE[layer],
    useOfThisTool: useOfTool(item.name, layer),
    checkpoints: CHECKPOINTS[layer],
    scales: pick(sorted(dedupe(all.filter((r) => themeById(r.theme)!.layers.includes(layer))))).slice(0, maxPerStage),
    emptyNote: null,
  })).map((f) => ({ ...f, emptyNote: f.scales.length ? null : `None of the ${item.name} scales speak directly to this layer. Work from the checkpoints below and bring the results in as the conversation needs them.` }));

  let lens: StageSection[] | null = null;
  if (model.stages.length) {
    lens = model.stages.map((st) => {
      const here = sorted(all.filter((r) => stagesForTheme(model, r.theme).some((x) => x.id === st.id)));
      const every = dedupe(here);
      const unique = pick(every);
      return { stageId: st.id, label: st.label, layer: st.layer, purpose: st.purpose, prompts: st.prompts, scales: unique.slice(0, maxPerStage), moreCount: Math.max(0, every.length - Math.min(unique.length, maxPerStage)) };
    });
  }

  const gaps: Gap[] = (PAIRS[input.assessmentId] ?? []).flatMap(([a, b, note]) => {
    const x = scoreOf(a), y = scoreOf(b);
    if (x === null || y === null) return [];
    const span = range(a).max - range(a).min;
    return [{ a, b, difference: Math.round(((x - y) / span) * 100), note }];
  });

  const ok = (c: Cond) => {
    const b = readings.get(c[0])?.[0]?.band ?? "none";
    return c[1] === "notHigh" ? b !== "high" && b !== "none" : c[1] === "notLow" ? b !== "low" && b !== "none" : b === c[1];
  };
  const patterns: Pattern[] = (PATTERNS[input.assessmentId] ?? []).filter((p) => p.when.every(ok)).map(({ id, layer, title, why, question }) => ({ id, layer, title, why, question }));

  // Where to start: the biggest pair gap, then watch-outs in the upper range, then strengths, up to three, one per theme.
  const focus: Focus[] = [];
  const themesUsed = new Set<ThemeId>();
  const gapFocus = [...gaps].sort((p, q) => Math.abs(q.difference) - Math.abs(p.difference)).filter((g) => Math.abs(g.difference) >= 25);
  for (const g of gapFocus.slice(0, 1)) {
    focus.push({ title: `${g.a} and ${g.b}`, why: `The two sit ${Math.abs(g.difference)} points apart on the scale. ${g.note}`, question: `What do you notice about the distance between ${g.a} and ${g.b}?`, scale: g.a });
  }
  for (const p of patterns) if (focus.length < 3) focus.push({ title: p.title, why: p.why, question: p.question, scale: p.id });
  for (const r of sorted(dedupe(all.filter((x) => x.band !== "none" && x.band !== "mid")))) {
    if (focus.length >= 3) break;
    if (themesUsed.has(r.theme)) continue;
    themesUsed.add(r.theme);
    focus.push({ title: r.scale, why: `${r.themeLabel}. ${r.band === "high" ? "Upper" : "Lower"} range.`, question: r.question, scale: r.scale });
  }

  const last = model.stages.length ? model.stages[model.stages.length - 1]! : null;
  const plan = {
    title: last ? `${model.name}: ${last.label}` : "Transfer: making it stick",
    prompts: last ? last.prompts : ["What will you do differently, and who will notice first?", "When will we look at the results again?"],
    fields: ["What I will try", "Which results it connects to", "When and where", "If it gets hard, I will", "How I will know it is working", "Who will support me"],
  };

  const interp = interpret(plugin, Object.fromEntries(requiredScales(plugin).flatMap((s) => (scoreOf(s.name) === null ? [] : [[s.id, scoreOf(s.name)!]]))));
  const evidence: CoachingReport["evidence"] =
    interp.mode === "raw_only"
      ? { mode: "raw_only", note: "Scores and questions only. Explanations of what each score means are added once the interpretation framework for this assessment is approved.", statements: [] }
      : { mode: "framework", note: "Includes reviewed interpretation statements.", statements: interp.statements.map((s) => ({ text: s.text, scale: s.source.scaleName, score: s.source.score })) };

  const coachNotes = [
    `${item.name}: ${item.use}`,
    "This is a conversation tool. Scores describe preferences and tendencies in a sample of answers, not ability or fixed traits. Let the coachee decide what fits.",
    "Bands are set against the scale's own range (top quarter, middle, bottom quarter), not against a norm group. Check the publisher's report for the norm used.",
    model.stages.length ? `The ${model.name} view regroups the same scores under its stages. Nothing is added; the four layers stay the foundation.` : "No extra model is selected, so the four layers carry the whole conversation.",
    REPEAT,
    ...(missing.length ? [`Not in the results: ${missing.join(", ")}.`] : []),
  ];

  return {
    assessment: { id: item.id, name: item.name, by: item.by, category: item.category, measures: item.measures, use: item.use },
    model: { id: model.id, name: model.name, summary: model.summary },
    coachee: input.coachee ?? "Coachee",
    date: input.date ?? new Date().toISOString().slice(0, 10),
    evidence,
    glance,
    missing,
    foundation,
    lens,
    gaps,
    patterns,
    focus,
    plan,
    coachNotes,
    flow: REPORT_FLOW,
  };
}

/** Example scores from the catalogue, for previews and tests. Scales without an example row are left out. */
export function exampleScores(assessmentId: string): Record<string, number> {
  const item = CATALOGUE.find((c) => c.id === assessmentId);
  return Object.fromEntries((item?.example.rows ?? []).map((r) => [r.label, r.score]));
}

export { THEMES };
