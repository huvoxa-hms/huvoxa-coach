import { describe, expect, it } from "vitest";
import { BUILT_IN, hints, parseCustom } from "@/lib/competencies/frameworks";

describe("competency sets", () => {
  it("ships ICF, EMCC and Huvoxa sets, not ICF only", () => {
    expect(BUILT_IN.map((f) => f.id)).toEqual(["huvoxa", "icf", "emcc"]);
    expect(BUILT_IN.find((f) => f.id === "icf")!.competencies.length).toBe(8);
  });
  it("parses a custom set, one per line, with optional description", () => {
    const c = parseCustom("Holds silence: lets the pause work\nChallenges kindly\n\n");
    expect(c.map((x) => x.name)).toEqual(["Holds silence", "Challenges kindly"]);
    expect(c[0]!.hint).toBe("lets the pause work");
  });
  it("rejects sets that are too small or too big", () => {
    expect(() => parseCustom("Only one")).toThrow();
    expect(() => parseCustom(Array.from({ length: 21 }, (_, i) => `c${i}`).join("\n"))).toThrow();
  });
  it("hints at the lowest and at a drop", () => {
    const h = hints([{ name: "A", latest: 2, average: 4, count: 4 }, { name: "B", latest: 5, average: 5, count: 4 }]);
    expect(h.length).toBe(2);
    expect(hints([])).toEqual([]);
  });
});
