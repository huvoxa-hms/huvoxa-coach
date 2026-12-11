import { parseLink, themeById, type ThemeId } from "./model-map";
import { linksFor } from "./links";
import { getAssessment } from "./registry";
import { catalogueItem } from "./catalogue";
import { zoneOf } from "./story";
import { nodeFor } from "./tree";
import type { ScoreSet } from "./combos";

/**
 * The whole picture: every score a coachee has, from every assessment, gathered by what it says about them
 * (the shared themes), then set beside what they told us in the needs analysis. Where the sources agree it is a finding;
 * where they disagree it is the best question to ask.
 */
export type Kind = "strength" | "gap" | "watch" | "settled" | "style";
export type Evidence = { assessmentId: string; assessment: string; scale: string; zone: "high" | "low"; kind: Kind; parent: string | null };
export type Gap = { id: string; name: string; importance: number; satisfaction: number };
export type ThemeView = {
  theme: ThemeId; label: string; meaning: string;
  strengths: Evidence[]; watch: Evidence[]; style: Evidence[]; settled: Evidence[];
  /** Needs-analysis area linked to this theme, if any. */
  said: Gap | null;
  verdict: "agree-concern" | "agree-strength" | "blind-spot" | "hidden-strength" | "assessments-only" | "said-only" | "none";
  note: string;
};

/** Needs-analysis area -> theme it speaks to. */
export const DOMAIN_THEME: Record<string, ThemeId> = {
  direction: "strategic-thinking", presence: "influence-presence", influence: "influence-presence", trust: "relationship-warmth",
  ownership: "leadership-empowerment", decisions: "decision-making", energy: "emotional-regulation", balance: "emotional-regulation",
  career: "drive-achievement", learning: "adaptability-learning",
};

const kindOf = (pol: "+" | "!" | "~", zone: "high" | "low"): Kind => (pol === "~" ? "style" : pol === "+" ? (zone === "high" ? "strength" : "gap") : zone === "high" ? "watch" : "settled");

export function wholePicture(scores: ScoreSet, gaps: Gap[] = []): ThemeView[] {
  const by = new Map<ThemeId, ThemeView>();
  const get = (t: ThemeId) => {
    let v = by.get(t);
    if (!v) { const th = themeById(t)!; v = { theme: t, label: th.label, meaning: th.meaning, strengths: [], watch: [], style: [], settled: [], said: null, verdict: "none", note: "" }; by.set(t, v); }
    return v;
  };
  for (const [aid, sc] of Object.entries(scores)) {
    const plugin = getAssessment(aid);
    if (!plugin) continue;
    for (const [scale, score] of Object.entries(sc)) {
      const s = plugin.scales.find((x) => x.name === scale);
      if (!s || (nodeFor(aid, scale)?.depth ?? 1) > 1) continue; // scales only: subscales explain a scale, they do not add to it
      const z = zoneOf((score - s.min) / (s.max - s.min));
      if (z === "mid") continue;
      const first = linksFor(aid, scale).map(parseLink);
      for (const l of first) {
        const kind = kindOf(l.polarity, z);
        const ev: Evidence = { assessmentId: aid, assessment: catalogueItem(aid)?.name ?? aid, scale, zone: z, kind, parent: nodeFor(aid, scale)?.parent ?? null };
        const v = get(l.theme);
        // Gaps (a "+" scale that is low) count as watch-outs for the picture.
        (kind === "strength" ? v.strengths : kind === "gap" || kind === "watch" ? v.watch : kind === "settled" ? v.settled : v.style).push(ev);
      }
    }
  }
  for (const g of gaps) { const t = DOMAIN_THEME[g.id]; if (t) { const v = get(t); if (!v.said || g.importance - g.satisfaction > v.said.importance - v.said.satisfaction) v.said = g; } }

  for (const v of by.values()) {
    const concern = v.watch.length, strong = v.strengths.length;
    const low = !!v.said && v.said.satisfaction <= 5, high = !!v.said && v.said.satisfaction >= 7;
    if (v.said && low && concern) { v.verdict = "agree-concern"; v.note = `They rate ${v.said.name} low (${v.said.satisfaction}/10) and the assessments point the same way. Start here.`; }
    else if (v.said && low && !concern && strong) { v.verdict = "hidden-strength"; v.note = `They are unhappy with ${v.said.name} (${v.said.satisfaction}/10), yet the assessments show strength here. Explore what is in the way: it may be confidence or context, not capability.`; }
    else if (v.said && high && concern) { v.verdict = "blind-spot"; v.note = `They are content with ${v.said.name} (${v.said.satisfaction}/10) while the assessments flag it. A possible blind spot: ask how others would rate it.`; }
    else if (v.said && high && strong) { v.verdict = "agree-strength"; v.note = `Both sources say ${v.said.name} is working. A strength to build on.`; }
    else if (v.said) { v.verdict = "said-only"; v.note = `They raised ${v.said.name} (${v.said.satisfaction}/10); the assessments say little about it.`; }
    else if (concern || strong) { v.verdict = "assessments-only"; v.note = concern ? "Shown in the assessments, not raised by the coachee." : "A strength in the assessments."; }
  }
  const rank: Record<ThemeView["verdict"], number> = { "agree-concern": 0, "blind-spot": 1, "hidden-strength": 2, "said-only": 3, "assessments-only": 4, "agree-strength": 5, none: 6 };
  return [...by.values()].filter((v) => v.verdict !== "none").sort((a, b) => rank[a.verdict] - rank[b.verdict] || b.watch.length - a.watch.length);
}
