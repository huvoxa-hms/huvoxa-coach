import { LIKERT_LABELS, getQuestionnaire, type LikertItem, type Questionnaire } from "./defs";

/** What a coachee sends back. Likert answers 1-5, wheel answers 1-10, free text up to 2000 characters. */
export type Answers = {
  likert: Record<string, number>;
  wheel: Record<string, { importance: number; satisfaction: number }>;
  text: Record<string, string>;
};

export type Band = "lower" | "middle" | "higher";
export type ScaleScore = { id: string; name: string; score: number; band: Band; starter: string | null };
export type DomainScore = { id: string; name: string; importance: number; satisfaction: number; gap: number; starter: string | null };
export type AreaScore = { id: string; name: string; satisfaction: number };
export type Scores = {
  areas?: AreaScore[];
  questionnaireId: string;
  scales: ScaleScore[];
  domains?: DomainScore[];
  /** The three domains with the largest positive gap, weighted by importance. Counted by rule, not by AI. */
  priorities?: string[];
};

export class AnswersInvalid extends Error {
  constructor(public issues: string[]) { super(issues[0] ?? "Some answers are missing"); this.name = "AnswersInvalid"; }
}

const band = (score: number): Band => (score < 40 ? "lower" : score > 60 ? "higher" : "middle");
const item = (v: number, it: LikertItem) => (it.reverse ? 6 - v : v);
/** Mean of 1-5 answers as 0-100. */
const toHundred = (mean: number) => Math.round(((mean - 1) / 4) * 100);

export function parseAnswers(def: Questionnaire, raw: Partial<Answers>): Answers {
  const issues: string[] = [];
  const likert: Answers["likert"] = {};
  const wheel: Answers["wheel"] = {};
  const text: Answers["text"] = {};
  const items: LikertItem[] = def.kind === "needs" ? def.readiness : def.kind === "likert" ? def.items : [];
  for (const it of items) {
    const v = Number(raw.likert?.[it.id]);
    if (!Number.isInteger(v) || v < 1 || v > 5) issues.push(`Please answer: "${it.text}"`);
    else likert[it.id] = v;
  }
  if (def.kind === "needs") {
    for (const d of def.domains) {
      const w = raw.wheel?.[d.id];
      const imp = Number(w?.importance), sat = Number(w?.satisfaction);
      if (!Number.isInteger(imp) || imp < 1 || imp > 10 || !Number.isInteger(sat) || sat < 1 || sat > 10) issues.push(`Please rate importance and satisfaction for "${d.name}"`);
      else wheel[d.id] = { importance: imp, satisfaction: sat };
    }
  }
  if (def.kind === "wheel") {
    for (const a of def.areas) {
      const w = raw.wheel?.[a.id];
      const sat = Number(w?.satisfaction);
      if (!Number.isInteger(sat) || sat < 1 || sat > 10) issues.push(`Please rate "${a.name}"`);
      else wheel[a.id] = { importance: sat, satisfaction: sat };
    }
  }
  for (const q of def.open ?? []) {
    const t = String(raw.text?.[q.id] ?? "").trim();
    if (t.length > 2000) issues.push("Keep each written answer under 2000 characters");
    if (t) text[q.id] = t;
  }
  if (issues.length) throw new AnswersInvalid(issues);
  return { likert, wheel, text };
}

export function scoreQuestionnaire(def: Questionnaire, a: Answers): Scores {
  if (def.kind === "wheel") {
    return { questionnaireId: def.id, scales: [], areas: def.areas.map((x) => ({ id: x.id, name: x.name, satisfaction: a.wheel[x.id]!.satisfaction })) };
  }
  if (def.kind === "likert") {
    const scales = def.scales.map((s) => {
      const its = def.items.filter((i) => i.scale === s.id);
      const mean = its.reduce((t, i) => t + item(a.likert[i.id]!, i), 0) / its.length;
      const score = toHundred(mean);
      const b = band(score);
      return { id: s.id, name: s.name, score, band: b, starter: b === "higher" ? s.starterHigh : b === "lower" ? s.starterLow : null };
    });
    return { questionnaireId: def.id, scales };
  }
  const domains: DomainScore[] = def.domains.map((d) => {
    const { importance, satisfaction } = a.wheel[d.id]!;
    const gap = importance - satisfaction;
    // A conversation starter only where it matters: important to them, and a real gap (or a clear strength).
    const starter = importance >= 6 && gap >= 2 ? d.starterLow : importance >= 6 && satisfaction >= 8 ? d.starterHigh : null;
    return { id: d.id, name: d.name, importance, satisfaction, gap, starter };
  });
  const priorities = [...domains].filter((d) => d.gap > 0).sort((x, y) => y.gap * y.importance - x.gap * x.importance).slice(0, 3).map((d) => d.id);
  const mean = def.readiness.reduce((t, i) => t + item(a.likert[i.id]!, i), 0) / def.readiness.length;
  const score = toHundred(mean);
  const b = band(score);
  const scales: ScaleScore[] = [{
    id: "readiness", name: "Readiness for change", score, band: b,
    starter: b === "lower" ? "Readiness looks low right now. What would make change feel safer, or is now not the time?" : b === "higher" ? "Readiness looks high. What would make the first step small enough to take this week?" : null,
  }];
  return { questionnaireId: def.id, scales, domains, priorities };
}

export const scaleLabel = (v: number) => LIKERT_LABELS[v - 1] ?? "";
export const questionnaireName = (id: string) => getQuestionnaire(id)?.name ?? id;
