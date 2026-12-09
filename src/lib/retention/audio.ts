import { and, eq, isNull, lte, ne } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { recordings } from "@/lib/db/schema";
import type { AudioStorage } from "@/lib/pipeline/storage";
import { audit } from "@/lib/security/audit";

/**
 * Audio is deleted immediately after transcription (spec s17). If a job fails, the 24-hour backstop sweep deletes it.
 * Every deletion is logged on the recording row so the coach can show it happened.
 */
export async function deleteRecording(db: Db, storage: AudioStorage, recordingId: string, by: string): Promise<boolean> {
  const [rec] = await db.select().from(recordings).where(eq(recordings.id, recordingId)).limit(1);
  if (!rec) return false;
  if (rec.deletedAt) return true;

  let result = "deleted";
  try {
    await storage.delete(rec.r2Key); // S3-compatible delete is a no-op if the object is already gone
    if (await storage.exists(rec.r2Key)) throw new Error("object still present after delete");
  } catch (err) {
    result = `failed: ${(err as Error).message}`;
  }
  const log = [...rec.deletionLog, { at: new Date().toISOString(), by, result }];
  if (result === "deleted") {
    await db.update(recordings).set({ status: "deleted", deletedAt: new Date(), deletionLog: log }).where(eq(recordings.id, recordingId));
    await audit(db, { actorId: null, action: "recording.deleted", entity: "recording", entityId: recordingId, meta: { by } });
    return true;
  }
  await db.update(recordings).set({ deletionLog: log }).where(eq(recordings.id, recordingId));
  return false;
}

/** Run on a schedule (see vercel.json). Deletes anything past its deadline, and anything left over from a failed job. */
export async function sweepDueRecordings(db: Db, storage: AudioStorage, now = new Date()): Promise<{ checked: number; deleted: number }> {
  const due = await db
    .select({ id: recordings.id })
    .from(recordings)
    .where(and(isNull(recordings.deletedAt), ne(recordings.status, "deleted"), lte(recordings.deleteDueAt, now)));
  let deleted = 0;
  for (const r of due) if (await deleteRecording(db, storage, r.id, "sweep")) deleted++;
  return { checked: due.length, deleted };
}
