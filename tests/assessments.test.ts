import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { hoganHds, interpret, highlights } from "@/lib/assessments/registry";
import { ImportInvalid, LicenceRequired, confirmLicence, importAssessment } from "@/lib/assessments/import";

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

describe("licence gate (coaches without the licence have no access)", () => {
  it("blocks import until the coach confirms the licence", async () => {
    const db = await createTestDb();
    const cipher = testCipher();
    const { id } = await makeCoach(db);
    const coacheeId = await makeCoachee(db, cipher, id);
    await expect(importAssessment(db, id, coacheeId, "hogan-hds", long)).rejects.toThrow(LicenceRequired);
    await confirmLicence(db, id, "hogan-hds");
    const row = await importAssessment(db, id, coacheeId, "hogan-hds", long);
    expect(row.scores.diligent).toBe(88);
  });
  it("stores nothing when validation fails", async () => {
    const db = await createTestDb();
    const cipher = testCipher();
    const { id } = await makeCoach(db);
    const coacheeId = await makeCoachee(db, cipher, id);
    await confirmLicence(db, id, "hogan-hds");
    await expect(importAssessment(db, id, coacheeId, "hogan-hds", "scale,score\nExcitable,10")).rejects.toThrow(ImportInvalid);
  });
});
