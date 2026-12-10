import { describe, expect, it } from "vitest";
import { QUESTIONNAIRES } from "@/lib/questionnaires/defs";
import { guideFor, suggestActivities } from "@/lib/questionnaires/guide";

describe("questionnaire guides", () => {
  it("every questionnaire has a guide", () => { for (const q of QUESTIONNAIRES) expect(guideFor(q.id), q.id).toBeTruthy(); });
  it("turns gaps and low scales into real activities", () => {
    const needs = QUESTIONNAIRES.find((q) => q.id === "needs-analysis")!;
    expect(suggestActivities(needs, { scales: [], priorities: ["ownership", "balance"] }).map((a) => a.activityId)).toEqual(["delegation-map", "boundary-reset"]);
    const ec = QUESTIONNAIRES.find((q) => q.id === "energy-check")!;
    expect(suggestActivities(ec, { scales: [{ id: "energy", band: "lower" }, { id: "stretch", band: "higher" }] }).length).toBe(2);
  });
});
