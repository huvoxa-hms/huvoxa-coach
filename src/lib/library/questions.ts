import { and, eq, isNull, or } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { questionPrefs, questions } from "@/lib/db/schema";
import { CHECKPOINTS, LAYERS, type Layer } from "@/lib/model/layers";
import { audit } from "@/lib/security/audit";
import type { Actor } from "@/lib/security/access";

/**
 * The coach's question library (spec s4, s26). Built-in questions belong to the model and cannot be edited, but a coach can
 * hide any of them for themselves. A coach's own questions are tied to a layer and a checkpoint, and only they use them.
 */
const need = (a: Actor) => { if (a.role !== "coach") throw new Error("Only coaches have a question library"); };

export async function listLibrary(db: Db, actor: Actor) {
  need(actor);
  const rows = await db.select().from(questions).where(or(isNull(questions.ownerCoachId), eq(questions.ownerCoachId, actor.userId)));
  const hidden = new Set((await db.select().from(questionPrefs).where(and(eq(questionPrefs.coachId, actor.userId), eq(questionPrefs.hidden, true)))).map((r) => r.questionId));
  return rows
    .map((q) => ({ id: q.id, layer: q.layer as Layer, checkpoint: q.checkpoint, text: q.text, intent: q.intent, own: q.ownerCoachId === actor.userId, active: q.active && !hidden.has(q.id) }))
    .sort((a, b) => LAYERS.indexOf(a.layer) - LAYERS.indexOf(b.layer) || a.checkpoint.localeCompare(b.checkpoint));
}

function check(input: { layer: string; checkpoint: string; text: string; intent: string }) {
  if (!(LAYERS as readonly string[]).includes(input.layer)) throw new Error("Choose a layer");
  const layer = input.layer as Layer;
  const cp = input.checkpoint.trim().toLowerCase();
  if (!CHECKPOINTS[layer].includes(cp)) throw new Error(`Choose a checkpoint that belongs to the ${layer} layer`);
  const text = input.text.trim();
  const intent = input.intent.trim();
  if (text.length < 8 || text.length > 300) throw new Error("A question should be 8 to 300 characters");
  if (!text.endsWith("?")) throw new Error("End the question with a question mark");
  if (intent.length < 5 || intent.length > 300) throw new Error("Say what this question is for (5 to 300 characters)");
  return { layer, checkpoint: cp, text, intent };
}

export async function addQuestion(db: Db, actor: Actor, input: { layer: string; checkpoint: string; text: string; intent: string }) {
  need(actor);
  const v = check(input);
  const dupe = (await listLibrary(db, actor)).find((q) => q.text.toLowerCase() === v.text.toLowerCase());
  if (dupe) throw new Error("That question is already in your library");
  const [q] = await db.insert(questions).values({ ...v, ownerCoachId: actor.userId, seed: false }).returning();
  await audit(db, { actorId: actor.userId, action: "question.added", entity: "question", entityId: q!.id });
  return q!;
}

export async function updateQuestion(db: Db, actor: Actor, id: string, input: { layer: string; checkpoint: string; text: string; intent: string }) {
  need(actor);
  const v = check(input);
  const done = await db.update(questions).set(v).where(and(eq(questions.id, id), eq(questions.ownerCoachId, actor.userId))).returning();
  if (!done[0]) throw new Error("You can only edit your own questions. Copy a built-in one to change it.");
}

export async function deleteQuestion(db: Db, actor: Actor, id: string) {
  need(actor);
  const done = await db.delete(questions).where(and(eq(questions.id, id), eq(questions.ownerCoachId, actor.userId))).returning();
  if (!done[0]) throw new Error("You can only delete your own questions");
}

/** Hides or shows a question for this coach only. Works on built-in and own questions. */
export async function setHidden(db: Db, actor: Actor, id: string, hidden: boolean) {
  need(actor);
  const [q] = await db.select().from(questions).where(and(eq(questions.id, id), or(isNull(questions.ownerCoachId), eq(questions.ownerCoachId, actor.userId)))).limit(1);
  if (!q) throw new Error("Question not found");
  await db.insert(questionPrefs).values({ coachId: actor.userId, questionId: id, hidden }).onConflictDoUpdate({ target: [questionPrefs.coachId, questionPrefs.questionId], set: { hidden } });
}

export async function hiddenIds(db: Db, coachId: string): Promise<Set<string>> {
  return new Set((await db.select().from(questionPrefs).where(and(eq(questionPrefs.coachId, coachId), eq(questionPrefs.hidden, true)))).map((r) => r.questionId));
}
