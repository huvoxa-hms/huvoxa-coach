import { SCALE_MAP } from "./model-map";
import { nodeFor, treeFor } from "./tree";

/**
 * Theme links for any scale or subscale. Order of precedence: the hand-made map (SCALE_MAP), then links written on the
 * node itself, then the nearest ancestor that has links. Groups with no links of their own get them from EXTRA below.
 */
const EXTRA: Record<string, Record<string, string[]>> = {
  "hogan-hpi": {
    "Service Orientation": ["relationship-warmth+"],
    "Stress Tolerance": ["emotional-regulation+"],
    Reliability: ["planning-execution+", "integrity-values+"],
    "Clerical Potential": ["planning-execution+"],
    "Sales Potential": ["influence-presence+", "drive-achievement+"],
    "Managerial Potential": ["leadership-empowerment+", "drive-achievement+"],
  },
};
const GROUP_DEFAULT: Record<string, string[]> = {
  "16pf": ["self-awareness~"],
  "hogan-hpi": ["drive-achievement~"],
};

export function linksFor(assessmentId: string, name: string): string[] {
  const direct = SCALE_MAP[assessmentId]?.[name] ?? EXTRA[assessmentId]?.[name];
  if (direct?.length) return direct;
  let n = nodeFor(assessmentId, name);
  while (n) {
    if (n.links?.length) return n.links;
    const viaMap = SCALE_MAP[assessmentId]?.[n.name];
    if (viaMap?.length) return viaMap;
    n = n.parent ? nodeFor(assessmentId, n.parent) : undefined;
  }
  return GROUP_DEFAULT[assessmentId] ?? [];
}

/** Dev-time check used by tests: every scored node resolves to at least one theme. */
export function unresolved(assessmentId: string): string[] {
  return (treeFor(assessmentId)?.nodes ?? []).filter((n) => !n.group && !linksFor(assessmentId, n.name).length).map((n) => n.name);
}
