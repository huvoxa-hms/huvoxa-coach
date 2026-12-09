import {
  deidentify,
  finalise,
  formatLine,
  joinDeidentified,
  type DeidentifiedText,
  type Draft,
  type Resolution,
  type VaultEntity,
} from "./deidentify";

/** `voice` is the provider's anonymous speaker number. The coach confirms once per voice who it is. */
export type RawSegment = { speaker: "coach" | "coachee" | "unknown"; startSec: number; text: string; voice?: number };
export type SafeSegment = { speaker: RawSegment["speaker"]; startSec: number; text: DeidentifiedText };

export type TranscriptDraft = {
  segments: { speaker: RawSegment["speaker"]; startSec: number; voice?: number; draft: Draft }[];
  /** One entry per flag across the transcript, so the coach can review them in order. */
  flags: { segment: number; flagIndex: number; snippet: string; reason: string }[];
  total: number;
};

export function deidentifyTranscript(segments: RawSegment[], entities: VaultEntity[]): TranscriptDraft {
  const out: TranscriptDraft["segments"] = [];
  const flags: TranscriptDraft["flags"] = [];
  let total = 0;
  segments.forEach((s, i) => {
    const draft = deidentify(s.text, entities);
    total += draft.total;
    draft.flags.forEach((f, fi) => flags.push({ segment: i, flagIndex: fi, snippet: f.snippet, reason: f.reason }));
    out.push({ speaker: s.speaker, startSec: s.startSec, voice: s.voice, draft });
  });
  return { segments: out, flags, total };
}

/** Turns a reviewed draft into safe segments and the single text block that may be sent to the AI. */
export function finaliseTranscript(
  draft: TranscriptDraft,
  entities: VaultEntity[],
  resolutions: { segment: number; resolution: Resolution }[] = [],
): { segments: SafeSegment[]; text: DeidentifiedText } {
  const safe: SafeSegment[] = draft.segments.map((s, i) => ({
    speaker: s.speaker,
    startSec: s.startSec,
    text: finalise(
      s.draft,
      entities,
      resolutions.filter((r) => r.segment === i).map((r) => r.resolution),
    ),
  }));
  const lines = safe.map((s) => formatLine(s.speaker, s.startSec, s.text));
  return { segments: safe, text: joinDeidentified(lines, "\n") };
}
