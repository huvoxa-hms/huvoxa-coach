import { describe, expect, it } from "vitest";
import { allTrees, treeFor } from "@/lib/assessments/tree";
import { CATALOGUE } from "@/lib/assessments/catalogue";
import { unresolved } from "@/lib/assessments/links";
import { COMBOS, matchCombos } from "@/lib/assessments/combos";
import { getAssessment } from "@/lib/assessments/registry";
import { buildStory } from "@/lib/assessments/story";
import { wholePicture } from "@/lib/assessments/whole";

describe("assessment trees", () => {
  it("every catalogue assessment has a tree that covers its top-level scales", () => {
    for (const c of CATALOGUE.filter((x) => x.kind === "assessment" && x.scales?.length)) {
      const t = treeFor(c.id);
      expect(t, c.id).toBeTruthy();
      for (const s of c.scales!) expect(t!.byName.has(typeof s === "string" ? s : (s as { name: string }).name), `${c.id}/${String(s)}`).toBe(true);
    }
  });
  it("every scored node resolves to at least one theme", () => {
    for (const t of allTrees()) expect(unresolved(t.id), t.id).toEqual([]);
  });
  it("builds a story for every node at low, middle and high", () => {
    for (const t of allTrees()) for (const n of t.nodes.filter((x) => !x.group)) {
      const s = getAssessment(t.id)!.scales.find((x) => x.name === n.name)!;
      for (const f of [0.1, 0.5, 0.9]) {
        const st = buildStory({ assessmentId: t.id, scale: n.name, score: Math.round(s.min + f * (s.max - s.min)), role: { level: "manager" } });
        expect(st.guide).toHaveLength(4);
        expect(st.domains).toBeTruthy();
      }
    }
  });
  it("stable scales are preferences that will not move", () => {
    const st = buildStory({ assessmentId: "disc", scale: "Dominance", score: 90 });
    expect(st.curve).toBe("preference");
    expect(st.move).toBe("stable");
    expect(st.pressured).toBeTruthy();
  });
});

describe("combinations", () => {
  it("refer only to real scales", () => {
    for (const c of COMBOS) for (const r of [c.a, c.b]) expect(getAssessment(r[0])?.scales.some((s) => s.name === r[1]), `${c.id} ${r[1]}`).toBe(true);
  });
  it("Bold and Skeptical both high is found", () => {
    const found = matchCombos({ "hogan-hds": { Bold: 90, Skeptical: 88 } });
    expect(found.map((c) => c.id)).toContain("hds-bold-skeptical");
  });
  it("matches across assessments", () => {
    expect(matchCombos({ "hogan-hds": { Bold: 90 }, eqi: { Empathy: 70 } }).map((c) => c.id)).toContain("x-bold-lowempathy");
  });
});

describe("whole picture", () => {
  it("flags where the questionnaire and the assessments agree", () => {
    const v = wholePicture({ "hogan-hds": { Skeptical: 90 } }, [{ id: "trust", name: "Trust", importance: 9, satisfaction: 3 }]);
    expect(v.find((t) => t.theme === "relationship-warmth")?.verdict).toBe("agree-concern");
  });
});

import { explainCombination } from "@/lib/assessments/explainer";
describe("combination explainer", () => {
  it("explains two risks that feed each other and shows the authored rule", () => {
    const r = explainCombination([{ assessmentId: "hogan-hds", scale: "Bold", score: 90 }, { assessmentId: "hogan-hds", scale: "Skeptical", score: 88 }])!;
    expect(r.tone).toBe("risk");
    expect(r.authored.map((c) => c.id)).toContain("hds-bold-skeptical");
    expect(r.areas).toHaveLength(5);
  });
  it("works across assessments and for five scales, and needs two", () => {
    expect(explainCombination([{ assessmentId: "disc", scale: "Dominance", score: 90 }])).toBeNull();
    const r = explainCombination([
      { assessmentId: "disc", scale: "Dominance", score: 90 }, { assessmentId: "eqi", scale: "Empathy", score: 30 }, { assessmentId: "hogan-hds", scale: "Bold", score: 85 },
      { assessmentId: "neo", scale: "Extraversion", score: 80 }, { assessmentId: "tki", scale: "Competing", score: 10 },
    ])!;
    expect(r.items).toHaveLength(5);
    expect(r.links).toHaveLength(10);
  });
});
