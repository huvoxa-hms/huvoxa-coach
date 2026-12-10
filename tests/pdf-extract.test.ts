import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { extractScalesFromText, pdfToText, toCsv } from "@/lib/assessments/pdf-extract";
import { hoganHds, hoganHpi } from "@/lib/assessments/registry";

describe("PDF score extraction", () => {
  it("finds each scale's number in plain text, UK or US spelling", () => {
    const t = "Excitable Percentile 34 Sceptical 71 Cautious score 88 Reserved 12 Leisurely 67 Bold 45 Mischievous 50 Colourful 22 Imaginative 9 Diligent 93 Dutiful 100";
    const r = extractScalesFromText(t, hoganHds);
    expect(r.found).toBe(11);
    expect(r.scores.skeptical).toBe(71);
    expect(r.scores.colorful).toBe(22);
    expect(r.scores.dutiful).toBe(100);
  });
  it("leaves a scale blank when no number is found, and ignores values over 100", () => {
    const r = extractScalesFromText("Excitable 340 Bold 45", hoganHds);
    expect(r.scores.excitable).toBeNull();
    expect(r.scores.bold).toBe(45);
  });
  it("builds a CSV the existing importer accepts", () => {
    const r = extractScalesFromText("Excitable 34 Skeptical 71 Cautious 88 Reserved 12 Leisurely 67 Bold 45 Mischievous 50 Colorful 22 Imaginative 9 Diligent 93 Dutiful 100", hoganHds);
    const parsed = hoganHds.parseImport(toCsv(hoganHds, r.scores as Record<string, number>));
    expect(hoganHds.validate(parsed.scores).issues).toEqual([]);
  });
  it("has an HPI plug-in with 7 scales", () => expect(hoganHpi.scales.length).toBe(7));
  it("reads a real PDF file", async () => {
    if (!existsSync("/tmp/hds.pdf")) return;
    const text = await pdfToText(new Uint8Array(readFileSync("/tmp/hds.pdf")));
    const r = extractScalesFromText(text, hoganHds);
    expect(r.found).toBe(11);
    expect(r.scores.cautious).toBe(88);
  });
});
