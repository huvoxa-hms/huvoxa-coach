import type { RawSegment } from "@/lib/privacy/transcript";

/**
 * Transcription is behind this interface so the provider can change. The provider must have no-retention terms and a
 * data processing agreement, and must be listed as a sub-processor in the consent form (spec s17, s22).
 * Provider choice is still open (spec s26), so only "mock" is wired in.
 */
export type DiarizedSegment = {
  startSec: number;
  text: string;
  /** Anonymous speaker number from the provider, e.g. 0 or 1. */
  speakerIndex: number;
  /** 0 to 1: similarity of this speaker to the coach's enrolled voice profile, when a profile exists. */
  coachSimilarity?: number;
};

export interface TranscriptionProvider {
  readonly name: string;
  transcribe(audioUrl: string): Promise<DiarizedSegment[]>;
}

export class MockTranscription implements TranscriptionProvider {
  readonly name = "mock";
  constructor(private segments: DiarizedSegment[] = []) {}
  async transcribe(): Promise<DiarizedSegment[]> {
    return this.segments;
  }
}

export function getTranscriptionProvider(): TranscriptionProvider {
  const which = process.env.TRANSCRIPTION_PROVIDER ?? "mock";
  if (which === "mock") return new MockTranscription();
  throw new Error(`Transcription provider "${which}" is not configured yet. Choose a no-retention provider (spec s26), then add its adapter.`);
}

/**
 * Coach versus coachee (spec s24). Uses the coach's voice profile when there is one. When confidence is low the
 * speaker stays "unknown" and the coach confirms the labels. The app never guesses silently.
 */
export const COACH_MATCH_THRESHOLD = 0.75;
export const COACHEE_MATCH_CEILING = 0.4;

export function assignSpeakers(segments: DiarizedSegment[]): { segments: RawSegment[]; needsConfirmation: boolean } {
  let needsConfirmation = false;
  const out: RawSegment[] = segments.map((s) => {
    let speaker: RawSegment["speaker"] = "unknown";
    if (s.coachSimilarity !== undefined) {
      if (s.coachSimilarity >= COACH_MATCH_THRESHOLD) speaker = "coach";
      else if (s.coachSimilarity <= COACHEE_MATCH_CEILING) speaker = "coachee";
    }
    if (speaker === "unknown") needsConfirmation = true;
    return { speaker, startSec: s.startSec, text: s.text };
  });
  return { segments: out, needsConfirmation };
}
