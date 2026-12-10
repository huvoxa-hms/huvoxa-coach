import { and, asc, desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { questionnaireResponses } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import type { Cipher } from "@/lib/security/crypto";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";
import { openAccess } from "@/lib/phase2/coachee-app";
import { getQuestionnaire } from "./defs";
import { parseAnswers, scoreQuestionnaire, type Answers, type Scores } from "./score";

/** The coach asks the coachee to complete a questionnaire. One open request per questionnaire at a time. */
export async function assignQuestionnaire(db: Db, actor: Actor, coacheeId: string, questionnaireId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  if (!getQuestionnaire(questionnaireId)) throw new Error("Unknown questionnaire");
  const [open] = await db.select().from(questionnaireResponses).where(and(eq(questionnaireResponses.coacheeId, c.id), eq(questionnaireResponses.questionnaireId, questionnaireId), eq(questionnaireResponses.status, "assigned"))).limit(1);
  if (open) return open.id;
  const [r] = await db.insert(questionnaireResponses).values({ coacheeId: c.id, coachId: actor.userId, questionnaireId }).returning({ id: questionnaireResponses.id });
  await audit(db, { actorId: actor.userId, action: "questionnaire.assigned", entity: "coachee", entityId: c.id, coacheeId: c.id, meta: { questionnaireId } });
  return r!.id;
}

export async function cancelQuestionnaire(db: Db, actor: Actor, coacheeId: string, responseId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  await db.delete(questionnaireResponses).where(and(eq(questionnaireResponses.id, responseId), eq(questionnaireResponses.coacheeId, c.id), eq(questionnaireResponses.status, "assigned")));
}

/** What the coachee sees: the requests waiting for them. */
export async function pendingForCoachee(db: Db, token: string) {
  const o = await openAccess(db, token);
  if (!o) return [];
  return db.select({ id: questionnaireResponses.id, questionnaireId: questionnaireResponses.questionnaireId }).from(questionnaireResponses)
    .where(and(eq(questionnaireResponses.coacheeId, o.coachee.id), eq(questionnaireResponses.status, "assigned"))).orderBy(asc(questionnaireResponses.assignedAt));
}

export async function openForCoachee(db: Db, token: string, responseId: string) {
  const o = await openAccess(db, token);
  if (!o) return null;
  const [r] = await db.select().from(questionnaireResponses).where(and(eq(questionnaireResponses.id, responseId), eq(questionnaireResponses.coacheeId, o.coachee.id), eq(questionnaireResponses.status, "assigned"))).limit(1);
  const def = r && getQuestionnaire(r.questionnaireId);
  return r && def ? { response: r, def } : null;
}

/** The coachee submits. Scores are worked out here by rule; nothing goes to AI. */
export async function submitQuestionnaire(db: Db, cipher: Cipher, token: string, responseId: string, raw: Partial<Answers>) {
  const found = await openForCoachee(db, token, responseId);
  if (!found) throw new Error("This questionnaire is not available any more. Ask your coach.");
  const answers = parseAnswers(found.def, raw);
  const scores = scoreQuestionnaire(found.def, answers);
  await completeResponse(db, cipher, found.response.id, found.response.coacheeId, answers, scores, `coachee:${found.response.coacheeId}`);
}

export async function completeResponse(db: Db, cipher: Cipher, id: string, coacheeId: string, answers: Answers, scores: Scores, actorId: string, at = new Date()) {
  await db.update(questionnaireResponses).set({ status: "completed", answersEnc: cipher.encrypt(JSON.stringify(answers)), scores, completedAt: at }).where(eq(questionnaireResponses.id, id));
  await audit(db, { actorId, action: "questionnaire.completed", entity: "coachee", entityId: coacheeId, coacheeId, meta: { questionnaireId: scores.questionnaireId } });
}

export type CompletedResponse = { id: string; questionnaireId: string; completedAt: Date; scores: Scores; text: Record<string, string> };

/** Everything the coach sees for one coachee: open requests and completed results, newest first. */
export async function listForCoach(db: Db, cipher: Cipher, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const rows = await db.select().from(questionnaireResponses).where(eq(questionnaireResponses.coacheeId, c.id)).orderBy(desc(questionnaireResponses.assignedAt));
  const open = rows.filter((r) => r.status === "assigned").map((r) => ({ id: r.id, questionnaireId: r.questionnaireId, assignedAt: r.assignedAt }));
  const done: CompletedResponse[] = rows.filter((r) => r.status === "completed" && r.scores && r.completedAt).map((r) => ({
    id: r.id, questionnaireId: r.questionnaireId, completedAt: r.completedAt!, scores: r.scores as Scores,
    text: r.answersEnc ? ((JSON.parse(cipher.decrypt(r.answersEnc)) as Answers).text ?? {}) : {},
  }));
  return { open, done };
}
