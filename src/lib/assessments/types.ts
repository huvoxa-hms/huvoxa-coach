export type ScaleDef = { id: string; name: string; min: number; max: number };

export type Validation = { ok: boolean; issues: string[] };

export type Statement = {
  text: string;
  /** Every statement points back to the score and scale behind it (spec s7). */
  source: { scaleId: string; scaleName: string; score: number };
};

export type FrameworkStatus = "draft" | "in_review" | "approved";

export type AssessmentPlugin = {
  id: string;
  name: string;
  version: string;
  publisher: string;
  scales: ScaleDef[];
  /** The scales every import must contain. Anything else in `scales` (subscales, facets) is optional. Unset = all scales. */
  requiredIds?: string[];
  /** Until a qualified person approves the framework, the app shows raw scores only (spec s20). */
  frameworkStatus: FrameworkStatus;
  /** Reviewed interpretation text per scale and band. Empty until supplied and approved. */
  framework: Record<string, { low?: string; mid?: string; high?: string }>;
  /** High means this score is flagged in highlights. */
  highAt: number;
  lowAt: number;
  parseImport(content: string): { scores: Record<string, number>; issues: string[] };
  validate(scores: Record<string, number>): Validation;
};

export type Interpretation =
  | { mode: "raw_only"; reason: string; rows: { scaleId: string; scaleName: string; score: number }[] }
  | { mode: "framework"; statements: Statement[] };

/** The scales a PDF import or a manual import form asks for. Subscales are entered in the walkthrough instead. */
export const requiredScales = (p: AssessmentPlugin): ScaleDef[] => (p.requiredIds ? p.scales.filter((s) => p.requiredIds!.includes(s.id)) : p.scales);
