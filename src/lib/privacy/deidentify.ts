/**
 * The de-identification layer (spec s9). Always on. It cannot be switched off, because the AI gateway only
 * accepts the `DeidentifiedText` type, and the only way to make one is `finalise()` in this file.
 *
 * Pipeline:  detect  ->  replace known identifiers  ->  flag anything uncertain  ->  coach reviews
 *            ->  finalise (final leak scan)  ->  DeidentifiedText
 *
 * Automatic redaction is strong but not perfect (spec s9). That is why unknown capitalised words are
 * flagged for the coach, and why `finalise()` refuses text that still contains a known identifier.
 */

import { sha256Hex } from "@/lib/security/crypto";

export type EntityKind = "person" | "organisation" | "place" | "role" | "other";

export type VaultEntity = {
  kind: EntityKind;
  /** The real value, e.g. "Anna van Rooyen". Held encrypted in the vault, decrypted only in memory. */
  value: string;
  aliases: string[];
  /** The neutral replacement, e.g. "Sponsor B". */
  label: string;
};

declare const brand: unique symbol;
/** Text that has passed the de-identification layer and the coach's review. Only `finalise()` creates one. */
export type DeidentifiedText = string & { readonly [brand]: "DeidentifiedText" };
const asDeidentified = (s: string) => s as DeidentifiedText;

export type Flag = {
  /** Positions in the draft output text. */
  start: number;
  end: number;
  snippet: string;
  reason: "possible_name" | "possible_number";
};

export type Draft = {
  /** Output with known identifiers replaced. NOT safe to send while `flags` is non-empty. */
  text: string;
  flags: Flag[];
  replacements: { label: string; count: number }[];
  total: number;
};

export type Resolution = { flagIndex: number; action: "safe" | "redact" };

export class DeidLeakError extends Error {
  constructor(public readonly count: number) {
    super(`De-identification blocked: ${count} known identifier(s) still present`);
    this.name = "DeidLeakError";
  }
}
export class UnresolvedFlagsError extends Error {
  constructor(public readonly count: number) {
    super(`${count} flagged item(s) must be reviewed before sending`);
    this.name = "UnresolvedFlagsError";
  }
}

/* ---------- helpers ---------- */

const NAME_PARTICLES = new Set(["van", "von", "der", "den", "del", "de", "la", "le", "bin", "bint", "abu", "al", "the", "and", "for"]);
/** Tokens of a person's name that are also everyday words: not turned into aliases automatically. */
const AMBIGUOUS_TOKENS = new Set([
  "will", "may", "mark", "rose", "grace", "hope", "faith", "bill", "art", "rich", "pat", "sue", "summer",
  "april", "june", "august", "joy", "dawn", "ruth", "lily", "amber", "ivy", "major", "bell", "hunter",
]);
const COMMON_CAPS = new Set([
  "I", "I'm", "I've", "I'll", "I'd", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
  "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December",
  "English", "Arabic", "Afrikaans", "Zulu", "Hogan", "Hello", "Thanks", "Yes", "No", "Okay", "Ok",
]);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const BOUNDARY_L = "(?<![\\p{L}\\p{N}])";
const BOUNDARY_R = "(?![\\p{L}\\p{N}])";

function termsFor(e: VaultEntity): string[] {
  const t = new Set<string>([e.value, ...e.aliases].map((s) => s.trim()).filter(Boolean));
  if (e.kind === "person") {
    for (const tok of e.value.split(/\s+/)) {
      const clean = tok.replace(/[^\p{L}'-]/gu, "");
      if (clean.length >= 3 && !NAME_PARTICLES.has(clean.toLowerCase()) && !AMBIGUOUS_TOKENS.has(clean.toLowerCase())) t.add(clean);
    }
  }
  return [...t];
}

type Hit = { start: number; end: number; label: string };

function findEntityHits(text: string, entities: VaultEntity[]): Hit[] {
  const hits: Hit[] = [];
  for (const e of entities) {
    for (const term of termsFor(e)) {
      const re = new RegExp(BOUNDARY_L + escapeRe(term) + BOUNDARY_R, "giu");
      for (const m of text.matchAll(re)) hits.push({ start: m.index!, end: m.index! + m[0].length, label: e.label });
    }
  }
  return hits;
}

const GENERIC: { re: RegExp; label: string }[] = [
  { re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, label: "[email]" },
  { re: /\bhttps?:\/\/[^\s)]+/g, label: "[link]" },
  { re: /\b784-?\d{4}-?\d{7}-?\d\b/g, label: "[id number]" },
  { re: /(?<![\w])\+?\d[\d\s().-]{7,}\d(?![\w])/g, label: "[phone]" },
  { re: /\b\d{9,}\b/g, label: "[id number]" },
];

function findGenericHits(text: string): Hit[] {
  const hits: Hit[] = [];
  for (const g of GENERIC) for (const m of text.matchAll(g.re)) hits.push({ start: m.index!, end: m.index! + m[0].length, label: g.label });
  return hits;
}

/** Longest match wins; earlier wins on a tie. Overlaps are dropped. */
function resolveOverlaps(hits: Hit[]): Hit[] {
  const sorted = [...hits].sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const kept: Hit[] = [];
  for (const h of sorted) if (!kept.some((k) => h.start < k.end && h.end > k.start)) kept.push(h);
  return kept.sort((a, b) => a.start - b.start);
}

function apply(text: string, hits: Hit[]): string {
  let out = "";
  let pos = 0;
  for (const h of hits) {
    out += text.slice(pos, h.start) + h.label;
    pos = h.end;
  }
  return out + text.slice(pos);
}

/** Map a position in the original text to the output text. */
function mapPos(pos: number, hits: Hit[]): number {
  let delta = 0;
  for (const h of hits) {
    if (h.end <= pos) delta += h.label.length - (h.end - h.start);
    else break;
  }
  return pos + delta;
}

/* ---------- main entry ---------- */

/** De-identify one piece of text. Returns a draft; call `finalise` after the coach has reviewed any flags. */
export function deidentify(text: string, entities: VaultEntity[]): Draft {
  const hits = resolveOverlaps([...findEntityHits(text, entities), ...findGenericHits(text)]);
  const out = apply(text, hits);

  const counts = new Map<string, number>();
  for (const h of hits) counts.set(h.label, (counts.get(h.label) ?? 0) + 1);

  const flags: Flag[] = [];
  // Capitalised words in the middle of a sentence that the vault does not know: possible names or places.
  const nameRe = /(?<=[\p{Ll},;:] )(\p{Lu}[\p{L}'’-]{2,}(?: \p{Lu}[\p{L}'’-]{2,})*)/gu;
  for (const m of text.matchAll(nameRe)) {
    const start = m.index!;
    const end = start + m[0].length;
    if (hits.some((h) => start < h.end && end > h.start)) continue;
    if (m[0].split(" ").every((w) => COMMON_CAPS.has(w))) continue;
    flags.push({ start: mapPos(start, hits), end: mapPos(end, hits), snippet: m[0], reason: "possible_name" });
  }
  // Any run of 5 or more digits that was not already caught: possible identifier or account number.
  for (const m of text.matchAll(/(?<![\w])\d{5,}(?![\w])/g)) {
    const start = m.index!;
    const end = start + m[0].length;
    if (hits.some((h) => start < h.end && end > h.start)) continue;
    flags.push({ start: mapPos(start, hits), end: mapPos(end, hits), snippet: m[0], reason: "possible_number" });
  }
  flags.sort((a, b) => a.start - b.start);

  return {
    text: out,
    flags,
    replacements: [...counts].map(([label, count]) => ({ label, count })),
    total: hits.length,
  };
}

/** Every real value (and alias) still present in `text`. Used as the last line of defence. */
export function findLeaks(text: string, entities: VaultEntity[]): string[] {
  const leaks: string[] = [];
  for (const e of entities) {
    for (const term of termsFor(e)) {
      const re = new RegExp(BOUNDARY_L + escapeRe(term) + BOUNDARY_R, "iu");
      if (re.test(text)) leaks.push(e.label);
    }
  }
  return leaks;
}

/**
 * The only way to produce DeidentifiedText.
 * - Every flag must be resolved by the coach: "safe" keeps the text, "redact" replaces it with "[redacted]".
 * - A final scan refuses the text if any known identifier is still in it.
 */
export function finalise(draft: Draft, entities: VaultEntity[], resolutions: Resolution[] = []): DeidentifiedText {
  const byIndex = new Map(resolutions.map((r) => [r.flagIndex, r.action]));
  const unresolved = draft.flags.filter((_, i) => !byIndex.has(i)).length;
  if (unresolved > 0) throw new UnresolvedFlagsError(unresolved);

  let text = draft.text;
  // Apply redactions from the end so earlier positions stay valid.
  const redactions = draft.flags
    .map((f, i) => ({ f, action: byIndex.get(i)! }))
    .filter((x) => x.action === "redact")
    .sort((a, b) => b.f.start - a.f.start);
  for (const { f } of redactions) text = text.slice(0, f.start) + "[redacted]" + text.slice(f.end);

  const leaks = findLeaks(text, entities);
  if (leaks.length > 0) throw new DeidLeakError(leaks.length);
  return asDeidentified(text);
}

/** Joining text that is already de-identified stays de-identified. */
export function joinDeidentified(parts: DeidentifiedText[], separator = "\n"): DeidentifiedText {
  return asDeidentified(parts.join(separator));
}

/**
 * Re-creates DeidentifiedText from text that was stored after approval. It refuses unless the text still matches the
 * hash recorded at approval, so edited or substituted text cannot get through.
 */
export function restoreApproved(text: string, approvedHash: string): DeidentifiedText {
  if (!approvedHash || sha256Hex(text) !== approvedHash) throw new Error("Stored text does not match the approved version");
  return asDeidentified(text);
}

/** A transcript line: a fixed time and speaker prefix (built from numbers and an enum) plus safe text. */
export function formatLine(speaker: "coach" | "coachee" | "unknown", startSec: number, text: DeidentifiedText): DeidentifiedText {
  const mm = String(Math.floor(startSec / 60)).padStart(2, "0");
  const ss = String(Math.floor(startSec % 60)).padStart(2, "0");
  const who = speaker === "coach" ? "Coach" : speaker === "coachee" ? "Coachee" : "Speaker";
  return asDeidentified(`[${mm}:${ss}] ${who}: ${text}`);
}

/** Put real values back into text that came back from the AI. Done in memory, for display to the coach only. */
export function reidentify(text: string, entities: VaultEntity[]): string {
  const byLabel = [...entities].sort((a, b) => b.label.length - a.label.length);
  let out = text;
  for (const e of byLabel) {
    out = out.replace(new RegExp(BOUNDARY_L + escapeRe(e.label) + BOUNDARY_R, "gu"), () => e.value);
  }
  return out;
}

/** Suggests the next neutral label, e.g. "Company X", "Person 2". */
export function suggestLabel(kind: EntityKind, taken: string[]): string {
  const has = (l: string) => taken.includes(l);
  if (kind === "organisation") {
    for (const c of "XYZWVUTSRQ") if (!has(`Company ${c}`)) return `Company ${c}`;
  }
  const base = { person: "Person", organisation: "Company", place: "Place", role: "Role", other: "Item" }[kind];
  for (let n = 1; ; n++) if (!has(`${base} ${n}`)) return `${base} ${n}`;
}
