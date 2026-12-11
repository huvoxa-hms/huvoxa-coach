import { CATALOGUE } from "./catalogue";
import { createPercentilePlugin } from "./percentile-plugin";
import { scoredNames } from "./tree";
import type { AssessmentPlugin, Interpretation, Statement } from "./types";

/**
 * Starting set (spec s7): Hogan HDS and MVPI. Interpretation text is publisher material and is not bundled.
 * Both stay in "draft" (raw scores only) until the interpretation framework is supplied and approved by a
 * qualified person. Your derailer 360 (self and others) is a different shape and is added as its own plug-in.
 */
export const hoganHds = createPercentilePlugin({
  id: "hogan-hds",
  name: "Hogan Development Survey (HDS)",
  publisher: "Hogan Assessments",
  scales: ["Excitable", "Skeptical", "Cautious", "Reserved", "Leisurely", "Bold", "Mischievous", "Colorful", "Imaginative", "Diligent", "Dutiful"],
  extraScales: scoredNames("hogan-hds"),
});

export const hoganMvpi = createPercentilePlugin({
  id: "hogan-mvpi",
  name: "Hogan Motives, Values, Preferences Inventory (MVPI)",
  publisher: "Hogan Assessments",
  scales: ["Aesthetic", "Affiliation", "Altruistic", "Commercial", "Hedonistic", "Power", "Recognition", "Science", "Security", "Tradition"],
  extraScales: scoredNames("hogan-mvpi"),
});

export const hoganHpi = createPercentilePlugin({
  id: "hogan-hpi",
  name: "Hogan Personality Inventory (HPI)",
  publisher: "Hogan Assessments",
  scales: ["Adjustment", "Ambition", "Sociability", "Interpersonal Sensitivity", "Prudence", "Inquisitive", "Learning Approach"],
  extraScales: scoredNames("hogan-hpi"),
});

const registry = new Map<string, AssessmentPlugin>();
export function registerAssessment(p: AssessmentPlugin) {
  registry.set(p.id, p);
}
export const getAssessment = (id: string) => registry.get(id);
export const listAssessments = () => [...registry.values()];
registerAssessment(hoganHds);
registerAssessment(hoganMvpi);
registerAssessment(hoganHpi);
// The rest of the catalogue: any tool whose report gives one number per scale.
for (const c of CATALOGUE) {
  if (c.kind !== "assessment" || !c.scales || registry.has(c.id)) continue;
  registerAssessment(createPercentilePlugin({ id: c.id, name: c.name, publisher: c.by, scales: c.scales, extraScales: scoredNames(c.id), min: c.min, max: c.max }));
}

/** "No evidence = no interpretation": the app explains only what an approved framework says. */
export function interpret(plugin: AssessmentPlugin, scores: Record<string, number>): Interpretation {
  const rows = plugin.scales
    .filter((s) => scores[s.id] !== undefined)
    .map((s) => ({ scaleId: s.id, scaleName: s.name, score: scores[s.id]! }));
  if (plugin.frameworkStatus !== "approved") {
    return { mode: "raw_only", reason: "The interpretation framework for this assessment has not been approved yet.", rows };
  }
  const statements: Statement[] = [];
  for (const r of rows) {
    const band = r.score >= plugin.highAt ? "high" : r.score <= plugin.lowAt ? "low" : "mid";
    const text = plugin.framework[r.scaleId]?.[band];
    if (text) statements.push({ text, source: { scaleId: r.scaleId, scaleName: r.scaleName, score: r.score } });
  }
  return { mode: "framework", statements };
}

/** Scales worth the coach's attention, by score alone. Safe to show without an approved framework. */
export function highlights(plugin: AssessmentPlugin, scores: Record<string, number>) {
  return plugin.scales
    .filter((s) => scores[s.id] !== undefined && (scores[s.id]! >= plugin.highAt || scores[s.id]! <= plugin.lowAt))
    .map((s) => ({ scaleId: s.id, scaleName: s.name, score: scores[s.id]!, band: scores[s.id]! >= plugin.highAt ? ("high" as const) : ("low" as const) }))
    .sort((a, b) => Math.abs(b.score - 50) - Math.abs(a.score - 50));
}
