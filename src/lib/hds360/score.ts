import { DERAILERS, FREQUENCY, GROUPS, itemKey, type GroupId } from "./items";

export const SELF_THRESHOLD = 65; // HDS percentile
export const OTHERS_THRESHOLD = 3.5; // mean of the 1-5 frequency scale

export type Status = "blind" | "acknowledged" | "selfCritical" | "none";
export const STATUS_LABEL: Record<Status, string> = { blind: "Blind spot", acknowledged: "Acknowledged", selfCritical: "Self-critical", none: "No signal" };

export function classify(selfPct: number, others: number): Status {
  const s = selfPct >= SELF_THRESHOLD, o = others >= OTHERS_THRESHOLD;
  return !s && o ? "blind" : s && o ? "acknowledged" : s && !o ? "selfCritical" : "none";
}

export type RaterInput = { group: GroupId; answers: Record<string, number> };
export type DerailerResult = {
  scale: string; label: string; self: number | null; others: number | null;
  /** Mean per rater group. A group with fewer raters than its minimum is hidden (null) so no one can be identified. */
  groups: Partial<Record<GroupId, number | null>>;
  status: Status | null;
};
export type RoundResult = {
  derailers: DerailerResult[];
  counts: Record<GroupId, { submitted: number; shown: boolean }>;
  enough: boolean;
  summary: Record<Status, number>;
};

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const round1 = (n: number | null) => (n == null ? null : Math.round(n * 10) / 10);

/** Rater-level mean per scale, then group mean, then the mean of the shown groups. */
export function scoreRound(raters: RaterInput[], self: Record<string, number> | null): RoundResult {
  const counts = Object.fromEntries(GROUPS.map((g) => [g.id, { submitted: raters.filter((r) => r.group === g.id).length, shown: false }])) as RoundResult["counts"];
  for (const g of GROUPS) counts[g.id].shown = counts[g.id].submitted >= g.min;
  const derailers = DERAILERS.map((d): DerailerResult => {
    const groups: DerailerResult["groups"] = {};
    const shownMeans: number[] = [];
    for (const g of GROUPS) {
      if (!counts[g.id].shown) { groups[g.id] = null; continue; }
      const perRater = raters.filter((r) => r.group === g.id).map((r) => mean(d.items.map((_, i) => r.answers[itemKey(d.scale, i)]).filter((v): v is number => Number.isFinite(v))));
      const gm = mean(perRater.filter((v): v is number => v != null));
      groups[g.id] = round1(gm);
      if (gm != null) shownMeans.push(gm);
    }
    const others = round1(mean(shownMeans));
    const selfPct = self?.[d.scale.toLowerCase()]; // stored by normalised scale id, e.g. "skeptical"
    const status = others != null && selfPct != null ? classify(selfPct, others) : null;
    return { scale: d.scale, label: d.label, self: selfPct ?? null, others, groups, status };
  });
  const summary: Record<Status, number> = { blind: 0, acknowledged: 0, selfCritical: 0, none: 0 };
  for (const d of derailers) if (d.status) summary[d.status]++;
  return { derailers, counts, enough: GROUPS.some((g) => counts[g.id].shown), summary };
}

export const frequencyLabel = (v: number) => FREQUENCY[v - 1] ?? "";
