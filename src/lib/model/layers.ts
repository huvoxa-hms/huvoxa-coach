/** The four-layer model: Relationship, Insight, Change, Transfer. Psychology under the hood, business on the surface. */
export const LAYERS = ["relationship", "insight", "change", "transfer"] as const;
export type Layer = (typeof LAYERS)[number];

export const LAYER_LABEL: Record<Layer, string> = {
  relationship: "Relationship",
  insight: "Insight",
  change: "Change",
  transfer: "Transfer",
};

export const CHECKPOINTS: Record<Layer, string[]> = {
  relationship: ["chemistry call", "three-way contracting", "opening frame", "alliance check"],
  insight: ["drivers", "derailers", "self-other gap", "assessment review"],
  change: ["stakes", "visible change", "link to drivers", "pressure-test", "if-then plan", "experiment review"],
  transfer: ["sponsor check-in", "feedforward", "relapse plan", "closing evidence review"],
};

export type LayerState = {
  contractAgreed: boolean;
  goalAgreed: boolean;
  evidenceOfSuccessAgreed: boolean;
  driversExplored: boolean;
  openExperiments: number;
  keptExperiments: number;
};

/**
 * PROPOSED rules from spec section 25. These are a starting point to be tested against two experienced coaches
 * on about 20 transcripts before anyone relies on them. The coach can always override, and overrides are recorded.
 */
export function proposeLayer(s: LayerState): { layer: Layer; reason: string } {
  if (!s.contractAgreed) return { layer: "relationship", reason: "No agreed contract yet" };
  if (!s.driversExplored) return { layer: "insight", reason: "Drivers have not been explored" };
  if (!s.goalAgreed || !s.evidenceOfSuccessAgreed || s.openExperiments === 0)
    return { layer: "change", reason: s.goalAgreed ? "No experiment is running" : "Goal and evidence of success are not agreed" };
  if (s.keptExperiments > 0) return { layer: "transfer", reason: "Experiments are running and being kept" };
  return { layer: "change", reason: "Experiments are open but not yet kept" };
}
