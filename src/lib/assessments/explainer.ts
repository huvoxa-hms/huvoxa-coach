import { parseLink, themeById, type ThemeId } from "./model-map";
import { linksFor } from "./links";
import { getAssessment } from "./registry";
import { catalogueItem } from "./catalogue";
import { nodeFor } from "./tree";
import { DOMAINS, THEME_WEIGHTS, type DomainId } from "./story-data";
import { COMBOS, type Combo } from "./combos";
import { curveFor, levelAt, weightsFor, zoneOf, type Zone } from "./story";

/**
 * Combination Explainer: any two to five scales, from any assessments, put side by side. Authored pair rules are shown when
 * they exist; for everything else the page composes a reading from what each scale is (strength, watch-out, style), where
 * it sits, which themes it feeds, and how that moves the five areas of work life. A starting point for the conversation.
 */
export type Pick = { assessmentId: string; scale: string; score: number };
export type Kind = "strength" | "watch" | "style" | "gap" | "settled";
export type Item = { key: string; assessmentId: string; assessment: string; scale: string; score: number; p: number; zone: Zone; kind: Kind; themes: ThemeId[]; short: string; level: Record<DomainId, number> };
export type Link = { a: string; b: string; type: "reinforce" | "offset" | "tension" | "add"; why: string };
export type Explained = {
  items: Item[];
  links: Link[];
  headline: string;
  tone: "power" | "shadow" | "risk" | "style" | "mixed";
  sentence: string;
  coach: string;
  ask: string;
  shared: string[];
  /** Combined level per area: pulled toward the weakest scale. */
  areas: { id: DomainId; label: string; combined: number; parts: { key: string; level: number }[] }[];
  authored: Combo[];
};

export const keyOf = (a: string, s: string) => `${a}::${s}`;
const first = (t: string) => t.split(/(?<=\.)\s/)[0] ?? t;

export function itemFor(pick: Pick): Item | null {
  const plugin = getAssessment(pick.assessmentId);
  const sc = plugin?.scales.find((x) => x.name === pick.scale);
  if (!plugin || !sc) return null;
  const p = (pick.score - sc.min) / (sc.max - sc.min);
  const zone = zoneOf(p);
  const links = linksFor(pick.assessmentId, pick.scale).map(parseLink);
  const pol = links[0]?.polarity ?? "~";
  const kind: Kind = pol === "~" ? "style" : pol === "+" ? (zone === "low" ? "gap" : "strength") : zone === "high" ? "watch" : "settled";
  const node = nodeFor(pick.assessmentId, pick.scale);
  const curve = curveFor(pick.assessmentId, pick.scale);
  const w = weightsFor(pick.assessmentId, pick.scale);
  const level = Object.fromEntries(DOMAINS.map((d) => [d.id, levelAt(curve, w[d.id], p)])) as Record<DomainId, number>;
  return {
    key: keyOf(pick.assessmentId, pick.scale), assessmentId: pick.assessmentId, assessment: catalogueItem(pick.assessmentId)?.name ?? pick.assessmentId,
    scale: pick.scale, score: pick.score, p, zone, kind, themes: [...new Set(links.map((l) => l.theme))],
    short: first(zone === "low" ? node?.low ?? "" : node?.high ?? ""), level,
  };
}

const isRisk = (k: Kind) => k === "watch" || k === "gap";

export function explainCombination(picks: Pick[]): Explained | null {
  const items = picks.map(itemFor).filter((x): x is Item => !!x);
  if (items.length < 2) return null;

  const links: Link[] = [];
  const shared = new Map<ThemeId, number>();
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const A = items[i]!, B = items[j]!;
    const common = A.themes.filter((t) => B.themes.includes(t));
    for (const t of common) shared.set(t, (shared.get(t) ?? 0) + 1);
    let type: Link["type"] = "add", why = "Different areas: they add up rather than interact.";
    if (A.kind === "style" && B.kind === "style" && A.zone !== B.zone && common.length) { type = "tension"; why = "Opposite pulls on the same area. Expect an inner tug-of-war."; }
    else if (common.length && isRisk(A.kind) === isRisk(B.kind) && A.kind !== "style" && B.kind !== "style") { type = "reinforce"; why = isRisk(A.kind) ? "Both feed the same area, so the risk compounds." : "Both feed the same area, so the strength doubles."; }
    else if (common.length && A.kind !== "style" && B.kind !== "style") { type = "offset"; why = "A strength sits against a risk in the same area: one can cushion the other."; }
    else if (common.length) { type = "reinforce"; why = "Both point at the same area, so it shows more strongly."; }
    else if (isRisk(A.kind) && isRisk(B.kind)) { type = "add"; why = "Two separate risks: watch for them landing on the same day."; }
    links.push({ a: A.key, b: B.key, type, why });
  }

  const risks = items.filter((i) => isRisk(i.kind)).length, strengths = items.filter((i) => i.kind === "strength" || i.kind === "settled").length, styles = items.filter((i) => i.kind === "style").length;
  let tone: Explained["tone"] = "mixed", headline = "A mixed picture";
  if (risks === items.length) { tone = "risk"; headline = links.some((l) => l.type === "reinforce") ? "Risks that feed each other" : "Several watch-outs together"; }
  else if (strengths === items.length) { tone = "power"; headline = "A strong combination"; }
  else if (styles === items.length) { tone = "style"; headline = links.some((l) => l.type === "tension") ? "Styles that pull against each other" : "A style that shows strongly"; }
  else if (risks && strengths) { tone = "shadow"; headline = "Strength with a shadow"; }

  const sentence = items.map((i) => `${i.scale} ${i.zone === "mid" ? "(middle)" : i.zone}${i.short ? `: ${i.short.replace(/\.$/, "")}` : ""}`).join(". ") + ".";
  const coach: Record<Explained["tone"], string> = {
    risk: "Pick the one that triggers the others and start there. Agree one early-warning sign and one reset.",
    power: "Name it as a strength, then ask where overuse would show. Use it deliberately for the goal.",
    shadow: "Use the strength to carry the change: ask how it can help manage the risk, not hide it.",
    style: "Do not try to change the styles. Coach how they choose between them, and what pressure does.",
    mixed: "Start with what the coachee recognises most. Test the link between the scales with a real example.",
  };
  const topShared = [...shared.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => themeById(t)!.label);
  const ask = topShared[0] ? `Where do these meet in your work, for example around ${topShared[0].toLowerCase()}?` : "Which of these shows first when the pressure is on, and who sees it?";

  const areas = DOMAINS.map((d) => {
    const parts = items.map((i) => ({ key: i.key, level: i.level[d.id] }));
    const mean = parts.reduce((s, x) => s + x.level, 0) / parts.length;
    const min = Math.min(...parts.map((x) => x.level));
    return { id: d.id, label: d.label, combined: Math.round(0.5 * mean + 0.5 * min), parts };
  });

  const zoneBy = new Map(items.map((i) => [i.key, i.zone]));
  const authored = COMBOS.filter((c) => zoneBy.get(keyOf(c.a[0], c.a[1])) === c.a[2] && zoneBy.get(keyOf(c.b[0], c.b[1])) === c.b[2]);
  return { items, links, headline, tone, sentence, coach: coach[tone], ask, shared: topShared.slice(0, 3), areas, authored };
}

/** Used by tests: all themes referenced exist. */
export const THEME_COUNT = Object.keys(THEME_WEIGHTS).length;
