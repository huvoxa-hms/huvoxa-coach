import { describe, expect, it } from "vitest";
import { COACHING_MODELS } from "@/lib/model/coaching-models";
import { LAYERS } from "@/lib/model/layers";
import { MAPPABLE, SCALE_MAP, THEMES, mapAssessmentToModel, parseLink, stagesForTheme, themeById } from "@/lib/assessments/model-map";

describe("assessment to coaching model map", () => {
  it("every catalogue assessment scale feeds at least one theme, and nothing extra is mapped", () => {
    for (const a of MAPPABLE) {
      const mapped = SCALE_MAP[a.id];
      expect(mapped, a.id).toBeTruthy();
      expect(Object.keys(mapped!).sort(), a.id).toEqual([...a.scales].sort());
      for (const s of a.scales) expect(mapped![s]!.length, `${a.id}/${s}`).toBeGreaterThan(0);
    }
    expect(Object.keys(SCALE_MAP).sort()).toEqual(MAPPABLE.map((a) => a.id).sort());
  });
  it("every link names a real theme", () => {
    for (const scales of Object.values(SCALE_MAP)) for (const links of Object.values(scales)) for (const l of links) expect(themeById(parseLink(l).theme), l).toBeTruthy();
  });
  it("every theme lands in a stage of every built-in model, and all four layers are served", () => {
    for (const m of COACHING_MODELS.filter((x) => x.stages.length)) {
      for (const t of THEMES) {
        const ids = t.stages[m.id];
        expect(ids?.length, `${t.id} in ${m.id}`).toBeGreaterThan(0);
        for (const id of ids!) expect(m.stages.some((s) => s.id === id), `${t.id}: ${m.id}/${id}`).toBe(true);
        expect(stagesForTheme(m, t.id).length).toBeGreaterThan(0);
      }
    }
    const served = new Set(THEMES.flatMap((t) => t.layers));
    for (const l of LAYERS) expect(served.has(l)).toBe(true);
  });
  it("every theme is used by at least one scale", () => {
    const used = new Set(Object.values(SCALE_MAP).flatMap((s) => Object.values(s).flat().map((l) => parseLink(l).theme)));
    for (const t of THEMES) expect(used.has(t.id), t.id).toBe(true);
  });
  it("groups an assessment under a model's stages, and under layers for the default model", () => {
    const grow = mapAssessmentToModel("tki", "grow");
    expect(grow.map((g) => g.stageId)).toContain("options");
    const star = mapAssessmentToModel("hogan-hds", "star");
    expect(star.map((g) => g.stageId)).toEqual(expect.arrayContaining(["situation", "action"]));
    const four = mapAssessmentToModel("hogan-hpi", "huvoxa");
    expect(four.map((g) => g.stageId).sort()).toEqual(["change", "insight", "relationship", "transfer"]);
  });
  it("an unmapped assessment gives no groups", () => {
    expect(mapAssessmentToModel("nothing", "grow")).toEqual([]);
  });
});
