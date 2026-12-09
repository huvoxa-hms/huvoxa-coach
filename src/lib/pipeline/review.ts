import { desc, eq } from "drizzle-orm";
import { deidRuns, transcripts } from "@/lib/db/schema";
import type { Actor } from "@/lib/security/access";
import { requireOwnSession } from "@/lib/security/access";
import type { TranscriptDraft } from "@/lib/privacy/transcript";
import type { RawSegment } from "@/lib/privacy/transcript";
import { buildDraft, type PipelineDeps } from "./process";

export type ReviewSegment = {
  index: number;
  speaker: RawSegment["speaker"];
  startSec: number;
  voice?: number;
  /** The draft split into plain parts and flagged parts (which the coach must decide on). */
  parts: { text: string; flagIndex?: number; reason?: string }[];
};

/** What the coach sees on the review screen: exactly what would be sent, with uncertain words marked. */
export async function getReview(deps: PipelineDeps, actor: Actor, sessionId: string) {
  const { db, cipher } = deps;
  await requireOwnSession(db, actor, sessionId);
  const [run] = await db.select().from(deidRuns).where(eq(deidRuns.sessionId, sessionId)).orderBy(desc(deidRuns.createdAt)).limit(1);
  if (!run?.draftEnc) return null;
  const { draft } = cipher.decryptJson<{ draft: TranscriptDraft }>(run.draftEnc);
  const [t] = await db.select().from(transcripts).where(eq(transcripts.sessionId, sessionId)).limit(1);

  const segments: ReviewSegment[] = draft.segments.map((s, index) => {
    const parts: ReviewSegment["parts"] = [];
    let pos = 0;
    s.draft.flags.forEach((f, flagIndex) => {
      if (f.start > pos) parts.push({ text: s.draft.text.slice(pos, f.start) });
      parts.push({ text: s.draft.text.slice(f.start, f.end), flagIndex, reason: f.reason });
      pos = f.end;
    });
    if (pos < s.draft.text.length) parts.push({ text: s.draft.text.slice(pos) });
    return { index, speaker: s.speaker, startSec: s.startSec, voice: s.voice, parts };
  });
  return {
    segments,
    flagCount: draft.flags.length,
    replacements: draft.total,
    speakersConfirmed: t?.speakerLabelsConfirmed ?? false,
  };
}

/** Rebuilds the draft from the stored raw transcript, e.g. after the coach adds a name to the vault. */
export async function redraft(deps: PipelineDeps, actor: Actor, sessionId: string) {
  const s = await requireOwnSession(deps.db, actor, sessionId);
  const [t] = await deps.db.select().from(transcripts).where(eq(transcripts.sessionId, sessionId)).limit(1);
  if (!t?.rawEnc) throw new Error("The raw transcript is no longer available");
  return buildDraft(deps, s.coacheeId, sessionId, deps.cipher.decryptJson<RawSegment[]>(t.rawEnc));
}
