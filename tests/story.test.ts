import { describe, expect, it } from "vitest";
import { MAPPABLE } from "@/lib/assessments/model-map";
import { getAssessment } from "@/lib/assessments/registry";
import { COACHING_MODELS } from "@/lib/model/coaching-models";
import { buildStory, curveFor, defaultTarget, levelAt } from "@/lib/assessments/story";
import { HDS_TEXT } from "@/lib/assessments/story-data";

describe("story", () => {
  it("every scale of every assessment builds a story in every model", () => {
    for (const a of MAPPABLE) for (const s of getAssessment(a.id)!.scales) for (const m of COACHING_MODELS) {
      const mid = Math.round((s.min + s.max) / 2);
      const st = buildStory({ assessmentId: a.id, scale: s.name, score: mid, modelId: m.id });
      expect(st.exercises.length, `${a.id}/${s.name}`).toBeGreaterThan(0);
      expect(st.stages.length).toBeGreaterThan(0);
      expect(st.about.length).toBeGreaterThan(10);
      expect(st.domains!.length).toBe(5);
      expect(st.guide.length).toBe(4);
    }
  });
  it("Bold: lowering it improves relationships, and more than it improves results", () => {
    const hi = buildStory({ assessmentId: "hogan-hds", scale: "Bold", score: 88, target: 88 });
    const lo = buildStory({ assessmentId: "hogan-hds", scale: "Bold", score: 88, target: 40 });
    const rel = (s: typeof hi) => s.domains!.find((d) => d.id === "relationships")!;
    expect(curveFor("hogan-hds", "Bold")).toBe("overplay");
    expect(rel(hi).now).toBe(rel(hi).then);
    expect(rel(lo).delta).toBeGreaterThan(20);
    expect(rel(lo).delta).toBeGreaterThan(lo.domains!.find((d) => d.id === "results")!.delta);
    expect(lo.direction).toBe("down");
    expect(lo.exercises[0]!.title).toBe(HDS_TEXT.Bold!.try.title);
  });
  it("defaults aim lower for overplayed scales and higher for strengths, and ease a preference back from the extremes", () => {
    expect(defaultTarget("overplay", 0, 100, 88)).toBe(35);
    expect(defaultTarget("overplay", 0, 100, 20)).toBe(20);
    expect(defaultTarget("more", 0, 100, 30)).toBe(70);
    expect(defaultTarget("preference", 0, 12, 6)).toBe(6);
    expect(defaultTarget("preference", 0, 12, 12)).toBe(7);
  });
  it("level never leaves 0 to 100 and a strength scores better with more", () => {
    for (const c of ["more", "less", "overplay"] as const) for (const w of [0, 0.5, 1]) for (const p of [0, 0.35, 1]) { const l = levelAt(c, w, p); expect(l).toBeGreaterThanOrEqual(0); expect(l).toBeLessThanOrEqual(100); }
    expect(levelAt("more", 0.8, 0.9)).toBeGreaterThan(levelAt("more", 0.8, 0.1));
  });
  it("switching model changes which stages carry a scale-specific question", () => {
    const a = buildStory({ assessmentId: "hogan-hds", scale: "Bold", score: 88, modelId: "grow" });
    const b = buildStory({ assessmentId: "hogan-hds", scale: "Bold", score: 88, modelId: "clear" });
    expect(a.stages.map((s) => s.label)).not.toEqual(b.stages.map((s) => s.label));
    expect(a.stages.some((s) => s.specific)).toBe(true);
  });
});
