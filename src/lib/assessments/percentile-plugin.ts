import type { AssessmentPlugin, FrameworkStatus, ScaleDef } from "./types";

/** UK spellings of the two HDS scales whose names differ are accepted as well. */
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "").replace("sceptical", "skeptical").replace("colourful", "colorful");

/** Splits one CSV line, honouring double quotes. */
function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q;
    } else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/**
 * Builds a plug-in for any assessment whose results are one percentile score per scale. A new assessment of this
 * shape is added by defining its scales and rules only, with no change to the rest of the app (spec s7).
 * Accepts two CSV layouts: "scale,score" rows, or one header row of scale names and one row of scores.
 */
export function createPercentilePlugin(opts: {
  id: string;
  name: string;
  publisher: string;
  version?: string;
  scales: string[];
  /** Optional deeper scores (subscales, facets, competencies). Accepted when present, never required. */
  extraScales?: string[];
  /** Score range printed in the report. Most are 0 to 100 percentiles; some (FIRO-B, TKI) use small whole numbers. */
  min?: number;
  max?: number;
  frameworkStatus?: FrameworkStatus;
  framework?: AssessmentPlugin["framework"];
}): AssessmentPlugin {
  const main: ScaleDef[] = opts.scales.map((n) => ({ id: norm(n), name: n, min: opts.min ?? 0, max: opts.max ?? 100 }));
  const extra: ScaleDef[] = (opts.extraScales ?? []).filter((n) => !main.some((m) => m.id === norm(n))).map((n) => ({ id: norm(n), name: n, min: opts.min ?? 0, max: opts.max ?? 100 }));
  const scales: ScaleDef[] = [...main, ...extra];
  const requiredIds = main.map((m) => m.id);
  const byNorm = new Map(scales.map((s) => [s.id, s]));

  return {
    id: opts.id,
    name: opts.name,
    version: opts.version ?? "1",
    publisher: opts.publisher,
    scales,
    requiredIds: extra.length ? requiredIds : undefined,
    frameworkStatus: opts.frameworkStatus ?? "draft",
    framework: opts.framework ?? {},
    highAt: 75,
    lowAt: 25,

    parseImport(content) {
      const issues: string[] = [];
      const scores: Record<string, number> = {};
      const lines = content.replace(/^﻿/, "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) return { scores, issues: ["The file has no data rows"] };

      const header = splitCsv(lines[0]!).map(norm);
      const take = (rawName: string, rawScore: string) => {
        const scale = byNorm.get(norm(rawName));
        if (!scale) { issues.push(`Unknown scale "${rawName}"`); return; }
        if (scale.id in scores) { issues.push(`Scale "${scale.name}" appears more than once`); return; }
        const n = Number(rawScore);
        if (rawScore.trim() === "" || !Number.isFinite(n)) { issues.push(`Score for "${scale.name}" is not a number`); return; }
        scores[scale.id] = n;
      };

      if (header.length === 2 && header[0] === "scale" && ["score", "percentile"].includes(header[1]!)) {
        for (const l of lines.slice(1)) { const [a, b] = splitCsv(l); take(a ?? "", b ?? ""); }
      } else {
        const names = splitCsv(lines[0]!);
        const vals = splitCsv(lines[1]!);
        names.forEach((n, i) => { if (byNorm.has(norm(n))) take(n, vals[i] ?? ""); });
        if (Object.keys(scores).length === 0) issues.push("No recognised scale names in the header row");
      }
      return { scores, issues };
    },

    validate(scores) {
      const issues: string[] = [];
      for (const s of scales) {
        const v = scores[s.id];
        if (v === undefined) { if (requiredIds.includes(s.id)) issues.push(`Missing scale: ${s.name}`); }
        else if (v < s.min || v > s.max) issues.push(`${s.name} is ${v}, outside ${s.min} to ${s.max}`);
      }
      return { ok: issues.length === 0, issues };
    },
  };
}
