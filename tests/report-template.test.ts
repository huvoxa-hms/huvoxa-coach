import { describe, expect, it } from "vitest";
import { COACHING_MODELS } from "@/lib/model/coaching-models";
import { MAPPABLE } from "@/lib/assessments/model-map";
import { REPORT_FLOW, bandOf, buildCoachingReport, exampleScores } from "@/lib/assessments/report-template";

describe("coaching report template", () => {
  it("builds all 108 reports (18 assessments x 6 models) with the same flow", () => {
    expect(MAPPABLE.length).toBe(18);
    expect(COACHING_MODELS.length).toBe(6);
    for (const a of MAPPABLE) for (const m of COACHING_MODELS) {
      const r = buildCoachingReport({ assessmentId: a.id, modelId: m.id, scores: exampleScores(a.id) });
      const tag = `${a.id}/${m.id}`;
      expect(r.flow, tag).toEqual(REPORT_FLOW);
      expect(r.glance.length, tag).toBe(a.scales.length);
      expect(r.foundation.map((f) => f.layer), tag).toEqual(["relationship", "insight", "change", "transfer"]);
      expect(r.foundation.filter((f) => f.scales.length > 0).length, tag).toBeGreaterThanOrEqual(2);
      expect(r.foundation.every((f) => f.scales.length > 0 || f.emptyNote), tag).toBe(true);
      if (m.stages.length) {
        expect(r.lens!.map((s) => s.stageId), tag).toEqual(m.stages.map((s) => s.id));
        expect(r.lens!.some((s) => s.scales.length > 0), tag).toBe(true);
      } else expect(r.lens, tag).toBeNull();
      expect(r.plan.prompts.length, tag).toBeGreaterThan(0);
      expect(r.evidence.mode, tag).toBe("raw_only");
    }
  });
  it("every report is about its own results", () => {
    const r = buildCoachingReport({ assessmentId: "tki", modelId: "grow", scores: { Competing: 11, Avoiding: 1, Collaborating: 6 } });
    const c = r.glance.find((g) => g.scale === "Competing")!;
    expect(c.band).toBe("high");
    expect(r.glance.find((g) => g.scale === "Compromising")!.band).toBe("none");
    expect(r.missing).toContain("Compromising");
    expect(r.focus.length).toBeGreaterThan(0);
  });
  it("bands follow the scale's own range", () => {
    expect(bandOf(80, 0, 100)).toBe("high");
    expect(bandOf(9, 0, 12)).toBe("high");
    expect(bandOf(2, 0, 9)).toBe("low");
    expect(bandOf(100, 40, 160)).toBe("mid");
    expect(bandOf(null, 0, 100)).toBe("none");
  });
  it("shows score pairs where the tool has them", () => {
    const r = buildCoachingReport({ assessmentId: "firo-b", modelId: "clear", scores: exampleScores("firo-b") });
    expect(r.gaps.length).toBe(3);
    expect(r.focus[0]!.title).toMatch(/Control|Inclusion/);
  });
  it("a watch-out scale in the upper range is asked about under pressure, not praised", () => {
    const r = buildCoachingReport({ assessmentId: "hogan-hds", modelId: "star", scores: { Bold: 90 } });
    const bold = r.glance.find((g) => g.scale === "Bold")!;
    expect(bold.polarity).toBe("!");
    expect(bold.question).toMatch(/pressure/);
  });
  it("DISC: high Dominance with low Influence is raised under Relationship; high Influence with low Steadiness too", () => {
    const a = buildCoachingReport({ assessmentId: "disc", modelId: "grow", scores: { Dominance: 85, Influence: 15, Steadiness: 50, Conscientiousness: 50 } });
    expect(a.patterns.map((p) => p.id)).toEqual(["d-high-i-low"]);
    expect(a.foundation[0]!.scales.length).toBeGreaterThan(0);
    expect(a.focus[0]!.title).toMatch(/Direct/);
    const b = buildCoachingReport({ assessmentId: "disc", modelId: "huvoxa", scores: { Dominance: 40, Influence: 85, Steadiness: 10, Conscientiousness: 50 } });
    expect(b.patterns.map((p) => p.id)).toEqual(["i-high-s-low"]);
    expect(buildCoachingReport({ assessmentId: "disc", scores: { Dominance: 85, Influence: 85, Steadiness: 50 } }).patterns).toEqual([]);
  });
  it("every scale has a plain-language note", () => {
    for (const a of MAPPABLE) {
      const r = buildCoachingReport({ assessmentId: a.id });
      for (const g of r.glance) expect(g.about.length, `${a.id}/${g.scale}`).toBeGreaterThan(10);
    }
  });
  it("rejects an assessment with no template", () => {
    expect(() => buildCoachingReport({ assessmentId: "nope" })).toThrow();
  });
});

import { buildReportPdf } from "@/lib/assessments/report-pdf";
describe("report PDF", () => {
  it("renders a PDF for every assessment and model", async () => {
    for (const a of MAPPABLE) for (const m of COACHING_MODELS) {
      const bytes = await buildReportPdf(buildCoachingReport({ assessmentId: a.id, modelId: m.id, scores: exampleScores(a.id) }));
      expect(String.fromCharCode(...bytes.slice(0, 5)), `${a.id}/${m.id}`).toBe("%PDF-");
    }
  }, 60000);
});
