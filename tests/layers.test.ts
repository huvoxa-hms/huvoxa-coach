import { describe, expect, it } from "vitest";
import { proposeLayer } from "@/lib/model/layers";
import { SEED_QUESTIONS } from "@/lib/model/seed-questions";
import { CHECKPOINTS } from "@/lib/model/layers";

const base = { contractAgreed: true, goalAgreed: true, evidenceOfSuccessAgreed: true, driversExplored: true, openExperiments: 1, keptExperiments: 0 };

describe("proposed current layer (spec s25 rules, to be validated)", () => {
  it("no contract means Relationship", () => expect(proposeLayer({ ...base, contractAgreed: false }).layer).toBe("relationship"));
  it("drivers not explored means Insight", () => expect(proposeLayer({ ...base, driversExplored: false }).layer).toBe("insight"));
  it("goal without an experiment means Change", () => expect(proposeLayer({ ...base, openExperiments: 0 }).layer).toBe("change"));
  it("experiments being kept means Transfer", () => expect(proposeLayer({ ...base, keptExperiments: 2 }).layer).toBe("transfer"));
  it("gives a reason the coach can read", () => expect(proposeLayer({ ...base, contractAgreed: false }).reason).toMatch(/contract/i));
});

describe("seed question library", () => {
  it("covers all four layers and uses only known checkpoints", () => {
    const layers = new Set(SEED_QUESTIONS.map((q) => q.layer));
    expect([...layers].sort()).toEqual(["change", "insight", "relationship", "transfer"]);
    for (const q of SEED_QUESTIONS) expect(CHECKPOINTS[q.layer]).toContain(q.checkpoint);
  });
  it("gives every question an intent", () => {
    for (const q of SEED_QUESTIONS) expect(q.intent.length).toBeGreaterThan(10);
  });
});
