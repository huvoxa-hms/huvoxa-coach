import { extractText, getDocumentProxy } from "unpdf";
import { requiredScales, type AssessmentPlugin } from "./types";

/**
 * Reads percentile scores from a results report PDF (for example a Hogan report). The PDF is read in memory and thrown away;
 * only the numbers go on. Report layouts differ, so this is a best effort: it finds each scale name and takes the first
 * whole number from 0 to 100 that follows it. The coach always checks the numbers on a review screen before they are saved.
 */
const ALIASES: Record<string, string[]> = { skeptical: ["sceptical"], colorful: ["colourful"] };
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export async function pdfToText(buf: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(buf);
  const { text } = await extractText(pdf, { mergePages: true });
  return Array.isArray(text) ? text.join("\n") : text;
}

export type Extracted = { scores: Record<string, number | null>; found: number; total: number };

export function extractScalesFromText(text: string, plugin: AssessmentPlugin): Extracted {
  const flat = text.replace(/\s+/g, " ");
  const scores: Record<string, number | null> = {};
  let found = 0;
  const todo = requiredScales(plugin);
  for (const s of todo) {
    const names = [s.name, ...(ALIASES[s.id] ?? [])];
    let value: number | null = null;
    for (const name of names) {
      const re = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b[^0-9]{0,40}?(\\d{1,3})(?![0-9])`, "gi");
      for (const m of flat.matchAll(re)) {
        const n = Number(m[1]);
        if (Number.isInteger(n) && n >= s.min && n <= s.max) { value = n; break; }
      }
      if (value != null) break;
    }
    scores[s.id] = value;
    if (value != null) found++;
  }
  return { scores, found, total: todo.length };
}

export const toCsv = (plugin: AssessmentPlugin, scores: Record<string, number>) =>
  "scale,score\n" + plugin.scales.filter((s) => s.id in scores).map((s) => `${s.name},${scores[s.id]}`).join("\n");
void norm;
