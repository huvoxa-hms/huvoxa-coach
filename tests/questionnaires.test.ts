import { describe, expect, it } from "vitest";
import { NEEDS_ANALYSIS, QUESTIONNAIRES, WORKING_STYLE } from "@/lib/questionnaires/defs";
import { AnswersInvalid, parseAnswers, scoreQuestionnaire } from "@/lib/questionnaires/score";

describe("questionnaires", () => {
  it("every item belongs to a declared scale and ids are unique", () => {
    for (const q of QUESTIONNAIRES) {
      if (q.kind === "wheel") { expect(q.areas.length).toBe(8); continue; }
      if (q.kind === "likert") {
        const ids = q.items.map((i) => i.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const it of q.items) expect(q.scales.some((s) => s.id === it.scale)).toBe(true);
        for (const s of q.scales) expect(q.items.filter((i) => i.scale === s.id).length).toBeGreaterThanOrEqual(2);
      }
    }
  });
  it("reverse-scored items flip", () => {
    const all5 = Object.fromEntries(WORKING_STYLE.items.map((i) => [i.id, 5]));
    const scores = scoreQuestionnaire(WORKING_STYLE, parseAnswers(WORKING_STYLE, { likert: all5, wheel: {}, text: {} }));
    const structure = scores.scales.find((s) => s.id === "structure")!;
    // three items score 5, one reversed item scores 1: mean 4 => 75
    expect(structure.score).toBe(75);
    expect(structure.band).toBe("higher");
  });
  it("needs analysis ranks gaps by gap x importance and flags the biggest first", () => {
    const wheel = Object.fromEntries(NEEDS_ANALYSIS.domains.map((d) => [d.id, { importance: 5, satisfaction: 5 }]));
    wheel.ownership = { importance: 10, satisfaction: 3 };
    wheel.energy = { importance: 8, satisfaction: 4 };
    wheel.career = { importance: 3, satisfaction: 1 };
    const likert = Object.fromEntries(NEEDS_ANALYSIS.readiness.map((r) => [r.id, 4]));
    const s = scoreQuestionnaire(NEEDS_ANALYSIS, parseAnswers(NEEDS_ANALYSIS, { likert, wheel, text: {} }));
    expect(s.priorities?.[0]).toBe("ownership");
    expect(s.priorities).toContain("energy");
    expect(s.domains!.find((d) => d.id === "ownership")!.starter).toBeTruthy();
    expect(s.domains!.find((d) => d.id === "career")!.starter).toBeNull(); // low importance: no starter
  });
  it("rejects missing or out-of-range answers", () => {
    expect(() => parseAnswers(WORKING_STYLE, { likert: {}, wheel: {}, text: {} })).toThrow(AnswersInvalid);
    const bad = Object.fromEntries(WORKING_STYLE.items.map((i) => [i.id, 9]));
    expect(() => parseAnswers(WORKING_STYLE, { likert: bad, wheel: {}, text: {} })).toThrow(AnswersInvalid);
  });
});
