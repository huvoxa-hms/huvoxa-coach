import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { consents, deidRuns, recordings, sessions, transcripts } from "@/lib/db/schema";
import { loadVault } from "@/lib/privacy/vault";
import { deidentifyTranscript, finaliseTranscript, type RawSegment } from "@/lib/privacy/transcript";
import type { Resolution } from "@/lib/privacy/deidentify";
import { sha256Hex, type Cipher } from "@/lib/security/crypto";
import type { Actor } from "@/lib/security/access";
import { requireOwnSession } from "@/lib/security/access";
import { audit } from "@/lib/security/audit";
import { deleteRecording } from "@/lib/retention/audio";
import { moveSession } from "./session";
import type { AudioStorage } from "./storage";
import { assignSpeakers, type TranscriptionProvider } from "./transcription";

export type PipelineDeps = { db: Db; cipher: Cipher; storage: AudioStorage; transcriber: TranscriptionProvider };

/** Step 1: the browser records on the device microphone and uploads straight to temporary storage. */
export async function startRecording(deps: PipelineDeps, actor: Actor, sessionId: string) {
  const s = await requireOwnSession(deps.db, actor, sessionId);
  if (s.status !== "consented" || !s.consentId) throw new Error("Recording needs a stored consent first");
  // Consent can be withdrawn after it was given (for example through the coachee link). Check at the moment recording starts.
  const [c] = await deps.db.select().from(consents).where(eq(consents.id, s.consentId)).limit(1);
  if (!c || c.withdrawnAt) throw new Error("The coachee has withdrawn consent. Do not record this session.");
  await moveSession(deps.db, sessionId, "recording");
  const prefix = (await deps.storage.prefixFor?.(actor.userId)) ?? "";
  const key = `${prefix}audio/${sessionId}/${randomUUID()}.webm`;
  const [rec] = await deps.db.insert(recordings).values({ sessionId, r2Key: key }).returning();
  const uploadUrl = await deps.storage.presignUpload(key, "audio/webm");
  await audit(deps.db, { actorId: actor.userId, action: "recording.started", entity: "recording", entityId: rec!.id, coacheeId: s.coacheeId, ip: actor.ip });
  return { recordingId: rec!.id, uploadUrl };
}

export async function finishRecording(
  deps: PipelineDeps, actor: Actor, sessionId: string, bytes: number,
  liveTags: { atSeconds: number; tag: string }[] = [],
) {
  await requireOwnSession(deps.db, actor, sessionId);
  await deps.db.update(sessions).set({ liveTags }).where(eq(sessions.id, sessionId));
  await moveSession(deps.db, sessionId, "processing");
  await deps.db.update(recordings).set({ status: "uploaded", bytes }).where(eq(recordings.sessionId, sessionId));
}

/**
 * Step 2: transcribe, delete the audio at once, then build the de-identification draft for the coach to review.
 * If transcription fails the audio stays only until the 24 hour backstop sweep deletes it (spec s17).
 */
export async function processSession(deps: PipelineDeps, sessionId: string, coachName?: string) {
  const { db, cipher, storage, transcriber } = deps;
  const [s] = await db.select().from(sessions).where(eq(sessions.id, sessionId)).limit(1);
  if (!s || s.status !== "processing") throw new Error("Session is not ready for processing");
  const [rec] = await db.select().from(recordings).where(eq(recordings.sessionId, sessionId)).orderBy(desc(recordings.createdAt)).limit(1);
  if (!rec) throw new Error("No recording for this session");

  await db.update(recordings).set({ status: "transcribing" }).where(eq(recordings.id, rec.id));
  let diarized;
  try {
    diarized = await transcriber.transcribe(await storage.presignDownload(rec.r2Key));
  } catch (err) {
    await db.update(recordings).set({ status: "failed" }).where(eq(recordings.id, rec.id));
    throw err;
  }

  // Audio is deleted immediately once the transcript exists.
  await db.update(recordings).set({ status: "transcribed" }).where(eq(recordings.id, rec.id));
  const deleted = await deleteRecording(db, storage, rec.id, "pipeline");

  const { segments, needsConfirmation } = assignSpeakers(diarized);
  await db
    .insert(transcripts)
    .values({ sessionId, rawEnc: cipher.encryptJson(segments), speakerLabelsConfirmed: !needsConfirmation })
    .onConflictDoUpdate({ target: transcripts.sessionId, set: { rawEnc: cipher.encryptJson(segments), speakerLabelsConfirmed: !needsConfirmation } });

  const draft = await buildDraft(deps, s.coacheeId, sessionId, segments, coachName);
  await moveSession(db, sessionId, "awaiting_approval");
  return { needsSpeakerConfirmation: needsConfirmation, flags: draft.flags.length, audioDeleted: deleted };
}

/** (Re)builds the review draft. Called after processing, after speaker labels change, and after a name is added. */
export async function buildDraft(deps: PipelineDeps, coacheeId: string, sessionId: string, segments: RawSegment[], coachName?: string) {
  const entities = await loadVault(deps.db, deps.cipher, coacheeId);
  // The coach's own name is identifying too.
  if (coachName) entities.push({ kind: "person", value: coachName, aliases: [], label: "Coach" });
  const draft = deidentifyTranscript(segments, entities);
  // Only one review draft per session. Older drafts hold unreplaced words, so they are removed.
  await deps.db.delete(deidRuns).where(and(eq(deidRuns.sessionId, sessionId), eq(deidRuns.status, "pending_review")));
  await deps.db.insert(deidRuns).values({
    sessionId,
    draftEnc: deps.cipher.encryptJson({ draft, coachName: coachName ?? null }),
    replacements: draft.total,
    // start = segment number, end = flag number within it (positions are not stored; they would reveal text length).
    flaggedForReview: draft.flags.map((f) => ({ start: f.segment, end: f.flagIndex, reason: f.reason })),
  });
  return draft;
}

/** The coach confirms who spoke where the app was not sure, then the draft is rebuilt. */
export async function confirmSpeakers(deps: PipelineDeps, actor: Actor, sessionId: string, labels: Record<number, "coach" | "coachee">, voiceLabels: Record<number, "coach" | "coachee"> = {}) {
  const s = await requireOwnSession(deps.db, actor, sessionId);
  const [t] = await deps.db.select().from(transcripts).where(eq(transcripts.sessionId, sessionId)).limit(1);
  if (!t?.rawEnc) throw new Error("The raw transcript is no longer available");
  const segs = deps.cipher.decryptJson<RawSegment[]>(t.rawEnc).map((seg, i) => (labels[i] ? { ...seg, speaker: labels[i]! } : seg.voice !== undefined && voiceLabels[seg.voice] ? { ...seg, speaker: voiceLabels[seg.voice]! } : seg));
  await deps.db.update(transcripts).set({ rawEnc: deps.cipher.encryptJson(segs), speakerLabelsConfirmed: true }).where(eq(transcripts.sessionId, sessionId));
  await audit(deps.db, { actorId: actor.userId, action: "speakers.confirmed", entity: "session", entityId: sessionId, coacheeId: s.coacheeId });
  return buildDraft(deps, s.coacheeId, sessionId, segs);
}

/**
 * Step 3: the coach previews exactly what the AI will receive and approves it. Every flagged item must be resolved.
 * Returns the approved text and the run id the AI gateway checks.
 */
export async function approveForAi(deps: PipelineDeps, actor: Actor, sessionId: string, resolutions: { segment: number; resolution: Resolution }[] = []) {
  const { db, cipher } = deps;
  const s = await requireOwnSession(db, actor, sessionId);
  if (s.status !== "awaiting_approval") throw new Error("Nothing is waiting for approval");
  const [run] = await db.select().from(deidRuns).where(eq(deidRuns.sessionId, sessionId)).orderBy(desc(deidRuns.createdAt)).limit(1);
  if (!run?.draftEnc) throw new Error("No draft to approve");
  const { draft } = cipher.decryptJson<{ draft: ReturnType<typeof deidentifyTranscript> }>(run.draftEnc);

  const entities = await loadVault(db, cipher, s.coacheeId);
  const stored = cipher.decryptJson<{ coachName: string | null }>(run.draftEnc);
  if (stored.coachName) entities.push({ kind: "person", value: stored.coachName, aliases: [], label: "Coach" });

  const { segments, text } = finaliseTranscript(draft, entities, resolutions); // throws if anything is unresolved or leaks
  const hash = sha256Hex(text);
  await db.update(transcripts).set({ segments: segments.map((x) => ({ speaker: x.speaker, startSec: x.startSec, text: x.text as string })) }).where(eq(transcripts.sessionId, sessionId));
  await db.update(deidRuns).set({ status: "approved", outputHash: hash, draftEnc: null, approvedBy: actor.userId, approvedAt: new Date() }).where(eq(deidRuns.id, run.id));
  await audit(db, { actorId: actor.userId, action: "deid.approved", entity: "deid_run", entityId: run.id, coacheeId: s.coacheeId, ip: actor.ip, meta: { replacements: run.replacements } });
  return { runId: run.id, text };
}
