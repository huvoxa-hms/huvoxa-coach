import { and, desc, eq, isNotNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { assessmentResults, coacheeNotes, questionnaireResponses, rehearsals, sessions, threesixtyRounds } from "@/lib/db/schema";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";

export type RecordItem = { at: Date; kind: "session" | "assessment" | "questionnaire" | "360" | "note" | "practice"; title: string; detail?: string };

/**
 * One timeline of everything held about a coachee: sessions, assessments, questionnaires, 360 rounds, notes they shared and practice conversations.
 * Only titles and counts here. Content (transcripts, answers) stays on its own screen. Coach-only, own coachee only.
 * Sessions with the matrix face (practice conversations) are the only avatar conversations; Cast avatar interviews are not planned.
 */
export async function recordTimeline(db: Db, actor: Actor, coacheeId: string): Promise<RecordItem[]> {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const [ss, ar, qr, rounds, notes, pr] = await Promise.all([
    db.select().from(sessions).where(eq(sessions.coacheeId, c.id)),
    db.select().from(assessmentResults).where(eq(assessmentResults.coacheeId, c.id)),
    db.select().from(questionnaireResponses).where(and(eq(questionnaireResponses.coacheeId, c.id), isNotNull(questionnaireResponses.completedAt))),
    db.select().from(threesixtyRounds).where(eq(threesixtyRounds.coacheeId, c.id)),
    db.select().from(coacheeNotes).where(and(eq(coacheeNotes.coacheeId, c.id), isNotNull(coacheeNotes.sharedAt))),
    db.select().from(rehearsals).where(and(eq(rehearsals.coacheeId, c.id), eq(rehearsals.status, "ended"))).orderBy(desc(rehearsals.endedAt)),
  ]);
  const out: RecordItem[] = [
    ...ss.map((x): RecordItem => ({ at: x.endedAt ?? x.startedAt ?? x.scheduledAt ?? x.createdAt, kind: "session", title: `Session ${x.number}`, detail: x.status })),
    ...ar.map((x): RecordItem => ({ at: x.importedAt, kind: "assessment", title: x.assessmentId, detail: x.label ?? undefined })),
    ...qr.map((x): RecordItem => ({ at: x.completedAt!, kind: "questionnaire", title: x.questionnaireId })),
    ...rounds.map((x): RecordItem => ({ at: x.closedAt ?? x.createdAt, kind: "360", title: x.title, detail: x.status })),
    ...notes.map((x): RecordItem => ({ at: x.sharedAt!, kind: "note", title: `Shared ${x.kind}` })),
    ...pr.map((x): RecordItem => ({ at: x.endedAt ?? x.createdAt, kind: "practice", title: `Practice with ${x.personaName}`, detail: x.transcriptEnc ? "transcript kept" : "no transcript" })),
  ];
  return out.sort((a, b) => b.at.getTime() - a.at.getTime());
}
