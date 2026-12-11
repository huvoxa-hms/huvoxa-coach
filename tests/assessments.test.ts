import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { hoganHds, interpret, highlights } from "@/lib/assessments/registry";
import { ImportInvalid, importAssessment } from "@/lib/assessments/import";
import { requiredScales } from "@/lib/assessments/types";

const long = `scale,score
Excitable,34
Skeptical,61
Cautious,79
Reserved,45
Leisurely,52
Bold,31
Mischievous,38
Colorful,27
Imaginative,40
Diligent,88
Dutiful,57`;

describe("assessment plug-ins", () => {
  it("reads the long layout (scale,score)", () => {
    const r = hoganHds.parseImport(long);
    expect(r.issues).toEqual([]);
    expect(r.scores.diligent).toBe(88);
    expect(hoganHds.validate(r.scores).ok).toBe(true);
  });
  it("reads the wide layout (one header row, one score row)", () => {
    const wide = "Excitable,Skeptical,Cautious,Reserved,Leisurely,Bold,Mischievous,Colorful,Imaginative,Diligent,Dutiful\n34,61,79,45,52,31,38,27,40,88,57";
    const r = hoganHds.parseImport(wide);
    expect(hoganHds.validate(r.scores).ok).toBe(true);
  });
  it("rejects missing, impossible and non-numeric values", () => {
    const bad = "scale,score\nExcitable,134\nSkeptical,abc\nFoo,10";
    const r = hoganHds.parseImport(bad);
    const v = hoganHds.validate(r.scores);
    const all = [...r.issues, ...v.issues].join(" | ");
    expect(all).toMatch(/not a number/);
    expect(all).toMatch(/Unknown scale "Foo"/);
    expect(all).toMatch(/outside 0 to 100/);
    expect(all).toMatch(/Missing scale/);
  });
  it("shows raw scores only until a framework is approved", () => {
    const i = interpret(hoganHds, hoganHds.parseImport(long).scores);
    expect(i.mode).toBe("raw_only");
  });
  it("explains only what an approved framework says, with the source score", () => {
    const approved = { ...hoganHds, frameworkStatus: "approved" as const, framework: { diligent: { high: "Tends to check and redo work." } } };
    const i = interpret(approved, hoganHds.parseImport(long).scores);
    expect(i.mode).toBe("framework");
    if (i.mode === "framework") {
      expect(i.statements).toHaveLength(1);
      expect(i.statements[0]!.source).toEqual({ scaleId: "diligent", scaleName: "Diligent", score: 88 });
    }
  });
  it("highlights the scores furthest from the middle", () => {
    const h = highlights(hoganHds, hoganHds.parseImport(long).scores);
    expect(h.map((x) => x.scaleName).slice(0, 2)).toEqual(["Diligent", "Cautious"]);
  });
});

describe("import (no licence prompts; the same tool can be imported many times)", () => {
  it("imports straight away and keeps every round with its label", async () => {
    const db = await createTestDb();
    const cipher = testCipher();
    const { id } = await makeCoach(db);
    const coacheeId = await makeCoachee(db, cipher, id);
    const row = await importAssessment(db, id, coacheeId, "hogan-hds", long, "Before coaching");
    expect(row.scores.diligent).toBe(88);
    const again = await importAssessment(db, id, coacheeId, "hogan-hds", long, "After coaching");
    expect(again.id).not.toBe(row.id);
    expect(again.label).toBe("After coaching");
  });
  it("stores nothing when validation fails", async () => {
    const db = await createTestDb();
    const cipher = testCipher();
    const { id } = await makeCoach(db);
    const coacheeId = await makeCoachee(db, cipher, id);
    await expect(importAssessment(db, id, coacheeId, "hogan-hds", "scale,score\nExcitable,10")).rejects.toThrow(ImportInvalid);
  });
});

describe("catalogue", () => {
  it("registers every assessment with a usable plugin and an example", async () => {
    const { CATALOGUE } = await import("@/lib/assessments/catalogue");
    const { getAssessment } = await import("@/lib/assessments/registry");
    const tools = CATALOGUE.filter((c) => c.kind === "assessment");
    expect(tools.length).toBeGreaterThan(15);
    for (const t of tools) { expect(requiredScales(getAssessment(t.id)!).length).toBe(t.scales!.length); expect(t.example.rows.length).toBeGreaterThan(0); }
  });
});
