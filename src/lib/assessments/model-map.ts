import { CATALOGUE } from "./catalogue";
import { COACHING_MODELS, getModel, type CoachingModel } from "@/lib/model/coaching-models";
import type { Layer } from "@/lib/model/layers";

/**
 * Assessment -> coaching model map.
 *
 * Hub and spoke: every assessment scale points to one to three common THEMES; every theme points to the coaching
 * layer(s) it serves and to the stage(s) of each built-in model. The map is therefore small to maintain: a new test
 * needs only its scales mapped to themes, and a new model needs only its stages mapped to themes.
 *
 * Polarity on a scale -> theme link says what a HIGH score means for that theme:
 *   "+" a strength to build on, "!" a watch-out to explore, "~" a preference or style, neither good nor bad.
 * Nothing here interprets a score. It says where in the coaching conversation a scale belongs, so the report builder
 * can group the coachee's results under the model's stages. Interpretation stays with the assessment plugins and
 * their evidence rules (no evidence = raw scores only).
 *
 * Scale names must match catalogue.ts exactly; tests/model-map.test.ts enforces that. Original wording only.
 */

export type ThemeId =
  | "self-awareness" | "emotional-regulation" | "drive-achievement" | "influence-presence" | "relationship-warmth"
  | "collaboration-teamwork" | "conflict-handling" | "strategic-thinking" | "creativity-innovation" | "planning-execution"
  | "adaptability-learning" | "integrity-values" | "decision-making" | "coaching-fit" | "leadership-empowerment" | "derailment-risk";

export type Polarity = "+" | "!" | "~";

export type Theme = {
  id: ThemeId;
  label: string;
  /** Plain-language meaning, used as the heading in generated reports. */
  meaning: string;
  /** Layers this theme serves, first is the main one. */
  layers: Layer[];
  /** Stage ids per built-in model, in the order they apply. */
  stages: Record<string, string[]>;
};

export const THEMES: Theme[] = [
  { id: "self-awareness", label: "Self-awareness", meaning: "How well they know their own patterns, and how closely that matches how others see them.", layers: ["insight"],
    stages: { grow: ["reality"], oskar: ["scaling", "know-how"], clear: ["listen", "explore"], fuel: ["understand"], star: ["situation"] } },
  { id: "emotional-regulation", label: "Composure and stress response", meaning: "How they handle pressure, setbacks and strong feeling, and what they need to stay steady.", layers: ["insight", "change"],
    stages: { grow: ["reality", "options"], oskar: ["scaling", "action"], clear: ["explore", "action"], fuel: ["understand", "explore"], star: ["situation", "action"] } },
  { id: "drive-achievement", label: "Drive and achievement", meaning: "How much they push for results, status or progress, and what they are aiming at.", layers: ["change"],
    stages: { grow: ["goal", "will"], oskar: ["outcome", "action"], clear: ["contract", "action"], fuel: ["frame", "explore"], star: ["task", "result"] } },
  { id: "influence-presence", label: "Influence and presence", meaning: "How they come across, persuade and take space in a room.", layers: ["change"],
    stages: { grow: ["options"], oskar: ["know-how", "action"], clear: ["explore", "action"], fuel: ["explore"], star: ["action"] } },
  { id: "relationship-warmth", label: "Warmth and connection", meaning: "How they build trust, show care and read other people.", layers: ["insight"],
    stages: { grow: ["reality"], oskar: ["know-how"], clear: ["listen"], fuel: ["understand"], star: ["situation", "action"] } },
  { id: "collaboration-teamwork", label: "Collaboration and teamwork", meaning: "How they work with others, share credit and fit into a team.", layers: ["change"],
    stages: { grow: ["options"], oskar: ["action"], clear: ["action"], fuel: ["explore"], star: ["action"] } },
  { id: "conflict-handling", label: "Handling disagreement", meaning: "How they behave when interests clash: push, avoid, give way or work it out.", layers: ["change"],
    stages: { grow: ["options", "will"], oskar: ["action"], clear: ["explore", "action"], fuel: ["explore"], star: ["situation", "action"] } },
  { id: "strategic-thinking", label: "Thinking and analysis", meaning: "How they take in information, see patterns and think ahead.", layers: ["insight"],
    stages: { grow: ["reality", "options"], oskar: ["know-how"], clear: ["explore"], fuel: ["understand", "explore"], star: ["task"] } },
  { id: "creativity-innovation", label: "Ideas and innovation", meaning: "How they generate new ideas and how they react to the unconventional.", layers: ["change"],
    stages: { grow: ["options"], oskar: ["know-how", "action"], clear: ["explore"], fuel: ["explore"], star: ["action"] } },
  { id: "planning-execution", label: "Planning and follow-through", meaning: "How they organise, finish what they start and keep standards.", layers: ["transfer"],
    stages: { grow: ["will"], oskar: ["action", "review"], clear: ["action", "review"], fuel: ["lay-out"], star: ["result"] } },
  { id: "adaptability-learning", label: "Adaptability and learning", meaning: "How they respond to change and keep learning once the coaching ends.", layers: ["transfer"],
    stages: { grow: ["will"], oskar: ["review"], clear: ["review"], fuel: ["lay-out"], star: ["result"] } },
  { id: "integrity-values", label: "Values and motives", meaning: "What they care about and what a role must give them to feel it is worthwhile.", layers: ["relationship"],
    stages: { grow: ["goal"], oskar: ["outcome"], clear: ["contract"], fuel: ["frame"], star: ["task"] } },
  { id: "decision-making", label: "Decision-making", meaning: "How they weigh evidence, risk and people when they decide.", layers: ["change"],
    stages: { grow: ["options"], oskar: ["action"], clear: ["action"], fuel: ["explore"], star: ["action"] } },
  { id: "coaching-fit", label: "How to work with them", meaning: "Their preferred pace, structure and way of being supported: use it to set up the coaching.", layers: ["relationship"],
    stages: { grow: ["goal"], oskar: ["outcome"], clear: ["contract"], fuel: ["frame"], star: ["task"] } },
  { id: "leadership-empowerment", label: "Leading and empowering others", meaning: "How they direct, delegate and bring out the best in people.", layers: ["change"],
    stages: { grow: ["options", "will"], oskar: ["action"], clear: ["action"], fuel: ["explore", "lay-out"], star: ["action"] } },
  { id: "derailment-risk", label: "Derailment risk", meaning: "Strengths that overplay under pressure and could cost them trust or results.", layers: ["insight", "change"],
    stages: { grow: ["reality", "options"], oskar: ["scaling", "action"], clear: ["explore", "action"], fuel: ["understand", "explore"], star: ["situation", "action"] } },
];

const THEME_BY_ID = new Map(THEMES.map((t) => [t.id, t]));
export const themeById = (id: string) => THEME_BY_ID.get(id as ThemeId);

type Link = `${ThemeId}${Polarity}`;

/** assessment id -> scale name -> theme links. Written as "theme" + polarity character. */
export const SCALE_MAP: Record<string, Record<string, Link[]>> = {
  "hogan-hds": {
    "Excitable": ["derailment-risk!", "emotional-regulation!"],
    "Skeptical": ["derailment-risk!", "relationship-warmth!"],
    "Cautious": ["derailment-risk!", "decision-making!"],
    "Reserved": ["derailment-risk!", "relationship-warmth!"],
    "Leisurely": ["derailment-risk!", "collaboration-teamwork!", "conflict-handling!"],
    "Bold": ["derailment-risk!", "leadership-empowerment!", "self-awareness!"],
    "Mischievous": ["derailment-risk!", "integrity-values!"],
    "Colorful": ["derailment-risk!", "influence-presence!"],
    "Imaginative": ["derailment-risk!", "creativity-innovation!"],
    "Diligent": ["derailment-risk!", "leadership-empowerment!", "planning-execution!"],
    "Dutiful": ["derailment-risk!", "decision-making!", "conflict-handling!"],
  },
  "hogan-hpi": {
    "Adjustment": ["emotional-regulation+"],
    "Ambition": ["drive-achievement+", "influence-presence+"],
    "Sociability": ["influence-presence+", "relationship-warmth~"],
    "Interpersonal Sensitivity": ["relationship-warmth+", "collaboration-teamwork+"],
    "Prudence": ["planning-execution+", "integrity-values+"],
    "Inquisitive": ["creativity-innovation+", "strategic-thinking+"],
    "Learning Approach": ["adaptability-learning+", "strategic-thinking+"],
  },
  "hogan-mvpi": {
    "Aesthetic": ["creativity-innovation~", "integrity-values~"],
    "Affiliation": ["collaboration-teamwork~", "relationship-warmth~"],
    "Altruistic": ["integrity-values~", "relationship-warmth~"],
    "Commercial": ["drive-achievement~", "integrity-values~"],
    "Hedonistic": ["integrity-values~", "coaching-fit~"],
    "Power": ["drive-achievement~", "influence-presence~"],
    "Recognition": ["drive-achievement~", "influence-presence~"],
    "Science": ["strategic-thinking~", "decision-making~"],
    "Security": ["planning-execution~", "adaptability-learning~"],
    "Tradition": ["integrity-values~", "adaptability-learning~"],
  },
  "mbti": {
    "Extraversion": ["influence-presence~", "coaching-fit~"],
    "Sensing": ["planning-execution~", "strategic-thinking~"],
    "Thinking": ["decision-making~", "conflict-handling~"],
    "Judging": ["planning-execution~", "adaptability-learning~"],
  },
  "disc": {
    "Dominance": ["drive-achievement+", "influence-presence+", "conflict-handling~", "coaching-fit~"],
    "Influence": ["influence-presence+", "relationship-warmth+", "coaching-fit~"],
    "Steadiness": ["collaboration-teamwork+", "relationship-warmth+", "coaching-fit~"],
    "Conscientiousness": ["planning-execution+", "decision-making~"],
  },
  "cliftonstrengths": {
    "Executing": ["planning-execution+", "drive-achievement+"],
    "Influencing": ["influence-presence+", "leadership-empowerment+"],
    "Relationship Building": ["relationship-warmth+", "collaboration-teamwork+"],
    "Strategic Thinking": ["strategic-thinking+", "creativity-innovation+"],
  },
  "neo": {
    "Neuroticism": ["emotional-regulation!", "self-awareness~"],
    "Extraversion": ["influence-presence+", "relationship-warmth~"],
    "Openness": ["creativity-innovation+", "adaptability-learning+"],
    "Agreeableness": ["collaboration-teamwork+", "conflict-handling~"],
    "Conscientiousness": ["planning-execution+", "drive-achievement+", "integrity-values+"],
  },
  "shl-opq": {
    "Relationships": ["influence-presence+", "relationship-warmth+", "conflict-handling~"],
    "Thinking Style": ["strategic-thinking+", "decision-making+", "creativity-innovation+"],
    "Feelings and Emotions": ["emotional-regulation+", "adaptability-learning~"],
  },
  "16pf": {
    "Extraversion": ["influence-presence+", "relationship-warmth~"],
    "Anxiety": ["emotional-regulation!"],
    "Tough-Mindedness": ["conflict-handling~", "relationship-warmth!"],
    "Independence": ["leadership-empowerment~", "collaboration-teamwork~", "coaching-fit~"],
    "Self-Control": ["planning-execution+", "emotional-regulation+"],
  },
  "birkman": {
    "Interests": ["integrity-values~", "drive-achievement~"],
    "Usual Behavior": ["self-awareness~", "coaching-fit~"],
    "Needs": ["coaching-fit~", "emotional-regulation~"],
    "Stress Behavior": ["emotional-regulation!", "derailment-risk!"],
  },
  "insights": {
    "Fiery Red": ["drive-achievement+", "influence-presence+", "decision-making~"],
    "Sunshine Yellow": ["influence-presence+", "relationship-warmth+", "creativity-innovation~"],
    "Earth Green": ["relationship-warmth+", "collaboration-teamwork+"],
    "Cool Blue": ["strategic-thinking+", "planning-execution+", "decision-making~"],
  },
  "firo-b": {
    "Expressed Inclusion": ["collaboration-teamwork~", "relationship-warmth~"],
    "Wanted Inclusion": ["collaboration-teamwork~", "coaching-fit~"],
    "Expressed Control": ["leadership-empowerment~", "influence-presence~"],
    "Wanted Control": ["coaching-fit~", "leadership-empowerment~"],
    "Expressed Affection": ["relationship-warmth~"],
    "Wanted Affection": ["relationship-warmth~", "coaching-fit~"],
  },
  "belbin": {
    "Plant": ["creativity-innovation+"],
    "Resource Investigator": ["influence-presence+", "relationship-warmth+"],
    "Co-ordinator": ["leadership-empowerment+", "collaboration-teamwork+"],
    "Shaper": ["drive-achievement+", "leadership-empowerment+"],
    "Monitor Evaluator": ["strategic-thinking+", "decision-making+"],
    "Teamworker": ["collaboration-teamwork+", "relationship-warmth+"],
    "Implementer": ["planning-execution+"],
    "Completer Finisher": ["planning-execution+"],
    "Specialist": ["strategic-thinking+", "adaptability-learning~"],
  },
  "tki": {
    "Competing": ["conflict-handling~", "influence-presence~"],
    "Collaborating": ["conflict-handling+", "collaboration-teamwork+"],
    "Compromising": ["conflict-handling~", "decision-making~"],
    "Avoiding": ["conflict-handling!"],
    "Accommodating": ["conflict-handling~", "relationship-warmth~"],
  },
  "eqi": {
    "Self-Perception": ["self-awareness+", "emotional-regulation~"],
    "Self-Expression": ["influence-presence+", "relationship-warmth~"],
    "Interpersonal": ["relationship-warmth+", "collaboration-teamwork+"],
    "Decision Making": ["decision-making+", "emotional-regulation+"],
    "Stress Management": ["emotional-regulation+", "adaptability-learning+"],
  },
  "lcp": {
    "Creative Competencies": ["leadership-empowerment+", "integrity-values+", "relationship-warmth+"],
    "Reactive Tendencies": ["derailment-risk!", "self-awareness!", "emotional-regulation!"],
  },
  "korn-ferry": {
    "Thought": ["strategic-thinking+", "decision-making+"],
    "Results": ["drive-achievement+", "planning-execution+"],
    "People": ["relationship-warmth+", "leadership-empowerment+"],
    "Self": ["self-awareness+", "adaptability-learning+"],
  },
  "enneagram": {
    "Type 1 Reformer": ["integrity-values~", "self-awareness~"],
    "Type 2 Helper": ["relationship-warmth~", "coaching-fit~"],
    "Type 3 Achiever": ["drive-achievement~", "influence-presence~"],
    "Type 4 Individualist": ["self-awareness~", "creativity-innovation~"],
    "Type 5 Investigator": ["strategic-thinking~", "coaching-fit~"],
    "Type 6 Loyalist": ["planning-execution~", "decision-making~", "emotional-regulation~"],
    "Type 7 Enthusiast": ["creativity-innovation~", "adaptability-learning~"],
    "Type 8 Challenger": ["leadership-empowerment~", "conflict-handling~"],
    "Type 9 Peacemaker": ["collaboration-teamwork~", "conflict-handling~"],
  },
};

export type ScaleLink = { theme: ThemeId; polarity: Polarity };

export function parseLink(l: string): ScaleLink {
  const polarity = l.slice(-1) as Polarity;
  return { theme: l.slice(0, -1) as ThemeId, polarity };
}

/** The themes a scale feeds. Empty when the assessment or scale is not mapped (say so, do not guess). */
export function themesForScale(assessmentId: string, scale: string): ScaleLink[] {
  return (SCALE_MAP[assessmentId]?.[scale] ?? []).map(parseLink);
}

/**
 * The stages of a model that a theme belongs to. Built-in models use the explicit table. A custom model has no table,
 * so its stages are matched by layer. The default four-layer model has no stages, so it returns [] and callers group by layer.
 */
export function stagesForTheme(model: CoachingModel, themeId: ThemeId) {
  const theme = THEME_BY_ID.get(themeId);
  if (!theme || model.stages.length === 0) return [];
  const explicit = theme.stages[model.id];
  if (explicit) return explicit.map((id) => model.stages.find((s) => s.id === id)).filter((s): s is NonNullable<typeof s> => !!s);
  return model.stages.filter((s) => theme.layers.includes(s.layer));
}

export type MappedScale = { scale: string; theme: ThemeId; polarity: Polarity };
export type StageGroup = { stageId: string; label: string; layer: Layer; items: MappedScale[] };

/**
 * Group one assessment's scales under a model's stages (or under the four layers for the default model).
 * This is the "matching" step; the report builder fills each group with scores, evidence and prompts later.
 */
export function mapAssessmentToModel(assessmentId: string, modelId: string | null | undefined): StageGroup[] {
  const model = getModel(modelId);
  const scales = SCALE_MAP[assessmentId] ?? {};
  const groups = new Map<string, StageGroup>();
  const add = (key: string, label: string, layer: Layer, item: MappedScale) => {
    const g = groups.get(key) ?? { stageId: key, label, layer, items: [] };
    g.items.push(item);
    groups.set(key, g);
  };
  for (const [scale, links] of Object.entries(scales)) {
    for (const raw of links) {
      const { theme, polarity } = parseLink(raw);
      const item = { scale, theme, polarity };
      if (model.stages.length === 0) {
        const layer = THEME_BY_ID.get(theme)!.layers[0]!;
        add(layer, layer[0]!.toUpperCase() + layer.slice(1), layer, item);
      } else {
        for (const st of stagesForTheme(model, theme)) add(st.id, st.label, st.layer, item);
      }
    }
  }
  return [...groups.values()];
}

export { COACHING_MODELS };

/** Ids of assessments in the catalogue that have scales and therefore need a mapping. */
export const MAPPABLE = CATALOGUE.filter((c) => c.kind === "assessment" && c.scales?.length).map((c) => ({ id: c.id, scales: c.scales! }));
