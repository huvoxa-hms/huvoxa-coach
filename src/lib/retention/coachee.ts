import { eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db";
import {
  assessmentResults, commitments, consents, coachees, debriefs, deletionRequests, goals, missedItems,
  coacheeFeedback, coacheeNotes, experimentCheckins, recordings, sessions, supervisorShares, transcripts, vaultEntities, threesixtyRaters, threesixtyRounds,
} from "@/lib/db/schema";
import type { AudioStorage } from "@/lib/pipeline/storage";
import { audit } from "@/lib/security/audit";
import { deleteRecording } from "./audio";
import { getContacts } from "@/lib/contacts/store";

/**
 * Deletion on request (spec s9, s22). One call removes everything held about a coachee: any audio still in
 * storage, raw and de-identified transcripts, debriefs, commitments, assessment results, supervisor shares,
 * consents, and the identity vault. The audit trail keeps only the fact that a deletion happened.
 *
 * Database backups: Neon keeps point-in-time history for its configured retention window. Set that window to the
 * shortest the business can accept and say so in the consent form (docs/OPERATIONS.md).
 */
export async function deleteCoachee(db: Db, storage: AudioStorage, coachId: string, coacheeId: string): Promise<Record<string, number>> {
  const [c] = await db.select().from(coachees).where(eq(coachees.id, coacheeId)).limit(1);
  if (!c || c.coachId !== coachId) throw new Error("Coachee not found");

  const [req] = await db.insert(deletionRequests).values({ coacheeId, coachId }).returning({ id: deletionRequests.id });
  const sess = await db.select({ id: sessions.id }).from(sessions).where(eq(sessions.coacheeId, coacheeId));
  const sessionIds = sess.map((s) => s.id);

  // Audio first: files cannot be recovered once the rows that point to them are gone.
  let audio = 0;
  if (sessionIds.length) {
    const recs = await db.select().from(recordings).where(inArray(recordings.sessionId, sessionIds));
    for (const r of recs) {
      const ok = await deleteRecording(db, storage, r.id, "coachee-deletion");
      if (!ok) throw new Error("Audio could not be deleted. Nothing else was removed. Try again.");
      audio++;
    }
  }

  // Reminder email addresses live in a separate database. Remove them first: it is safe to repeat if a later step fails.
  const raterRows = await db.select({ id: threesixtyRaters.id }).from(threesixtyRaters).innerJoin(threesixtyRounds, eq(threesixtyRounds.id, threesixtyRaters.roundId)).where(eq(threesixtyRounds.coacheeId, coacheeId));
  await getContacts().removeSubjects("coachee", [coacheeId]);
  await getContacts().removeSubjects("rater", raterRows.map((r) => r.id));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const count = async (table: any, col: any, ids: string[]): Promise<number> => {
    if (!ids.length) return 0;
    const rows = (await db.delete(table).where(inArray(col, ids)).returning()) as unknown as unknown[];
    return rows.length;
  };
  const result: Record<string, number> = {
    audio,
    transcripts: await count(transcripts, transcripts.sessionId, sessionIds),
    debriefs: await count(debriefs, debriefs.sessionId, sessionIds),
    supervisorShares: (await db.delete(supervisorShares).where(eq(supervisorShares.coacheeId, coacheeId)).returning()).length,
    experimentCheckins: (await db.delete(experimentCheckins).where(eq(experimentCheckins.coacheeId, coacheeId)).returning()).length,
    commitments: (await db.delete(commitments).where(eq(commitments.coacheeId, coacheeId)).returning()).length,
    missedItems: (await db.delete(missedItems).where(eq(missedItems.coacheeId, coacheeId)).returning()).length,
    goals: (await db.delete(goals).where(eq(goals.coacheeId, coacheeId)).returning()).length,
    assessmentResults: (await db.delete(assessmentResults).where(eq(assessmentResults.coacheeId, coacheeId)).returning()).length,
    coacheeNotes: (await db.delete(coacheeNotes).where(eq(coacheeNotes.coacheeId, coacheeId)).returning()).length,
    coacheeFeedback: (await db.delete(coacheeFeedback).where(eq(coacheeFeedback.coacheeId, coacheeId)).returning()).length,
    consents: (await db.delete(consents).where(eq(consents.coacheeId, coacheeId)).returning()).length,
    vault: (await db.delete(vaultEntities).where(eq(vaultEntities.coacheeId, coacheeId)).returning()).length,
  };
  // Sessions, briefings, recordings and deid runs go with the coachee row (cascade).
  result.sessions = sessionIds.length;
  await db.delete(coachees).where(eq(coachees.id, coacheeId));

  await db.update(deletionRequests).set({ completedAt: new Date(), result }).where(eq(deletionRequests.id, req!.id));
  await audit(db, { actorId: coachId, action: "coachee.deleted", entity: "coachee", entityId: coacheeId, coacheeId, meta: result });
  return result;
}
