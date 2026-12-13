import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/lib/db";
import { assessmentResults, coachees, consents, debriefs, goals, questionnaireResponses, sessions } from "@/lib/db/schema";
import { makeStructured, runAi } from "@/lib/ai/gateway";
import type { AiProvider } from "@/lib/ai/provider";
import { cleanerFor } from "@/lib/watch/advice";
import { COACHING_TYPES } from "@/lib/model/coaching-types";
import { listModels } from "@/lib/model/custom-models";
import { audit } from "@/lib/security/audit";
import type { Cipher } from "@/lib/security/crypto";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";
import { getQuestionnaire } from "@/lib/questionnaires/defs";

type Deps = { db: Db; cipher: Cipher; providerOverride?: AiProvider };

export type Step = { k: string; done: boolean; hint: string; tab?: string };

/** "Where you are", worked out from what exists. Nothing here is ticked by hand. */
export async function journeyFor(db: Db, coacheeId: string) {
  const qs = await db.select().from(questionnaireResponses).where(and(eq(questionnaireResponses.coacheeId, coacheeId), eq(questionnaireResponses.status, "completed")));
  const asked = await db.select({ id: questionnaireResponses.id }).from(questionnaireResponses).where(eq(questionnaireResponses.coacheeId, coacheeId));
  const [consent] = await db.select({ id: consents.id }).from(consents).where(and(eq(consents.coacheeId, coacheeId), eq(consents.kind, "recording"), isNull(consents.withdrawnAt))).limit(1);
  const [goal] = await db.select({ id: goals.id }).from(goals).where(and(eq(goals.coacheeId, coacheeId), eq(goals.status, "active"))).orderBy(desc(goals.createdAt)).limit(1);
  const results = await db.select({ id: assessmentResults.id }).from(assessmentResults).where(eq(assessmentResults.coacheeId, coacheeId));
  const sess = await db.select({ status: sessions.status }).from(sessions).where(eq(sessions.coacheeId, coacheeId));
  const held = sess.filter((s) => ["analysed", "closed", "notes_only"].includes(s.status)).length;
  const needs = qs.some((q) => q.questionnaireId === "needs-analysis");
  const steps: Step[] = [
    { k: "Needs analysis", done: needs, hint: needs ? "Completed by your coachee." : asked.length ? "Sent. Waiting for your coachee." : "Send it from the Insights tab.", tab: "insights" },
    { k: "Consent", done: !!consent, hint: consent ? "Your coachee agreed on their phone." : "Pair with your coachee on the Their app tab.", tab: "connect" },
    { k: "Understand", done: qs.length + results.length > 1 || (needs && qs.length + results.length > 0 && qs.length > 1), hint: "Add an assessment or another questionnaire.", tab: "insights" },
    { k: "Goal and plan", done: !!goal, hint: goal ? "A goal is set." : "Build the plan below.", tab: "plan" },
    { k: "Sessions", done: held > 0, hint: held ? `${held} held.` : "Start the first session.", tab: "sessions" },
  ];
  return { steps, needs, consent: !!consent, drivers: qs.length + results.length > 0, held, hasGoal: !!goal };
}

/** Keeps the two milestone columns the briefing reads in step with what has actually happened. */
export async function syncMilestones(db: Db, coacheeId: string) {
  const j = await journeyFor(db, coacheeId);
  const [c] = await db.select().from(coachees).where(eq(coachees.id, coacheeId)).limit(1);
  if (!c) return;
  const patch: Partial<typeof coachees.$inferInsert> = {};
  if (j.consent && !c.contractAgreedAt) patch.contractAgreedAt = new Date();
  if (j.drivers && !c.driversExploredAt) patch.driversExploredAt = new Date();
  if (Object.keys(patch).length) await db.update(coachees).set(patch).where(eq(coachees.id, coacheeId));
}

export const PlanDraft = z.object({
  goal: z.string().min(5).max(400),
  behaviour: z.string().max(300).optional().default(""),
  perception: z.string().max(300).optional().default(""),
  impact: z.string().max(300).optional().default(""),
  type: z.string().nullable(),
  model: z.string().nullable(),
  why: z.array(z.string().min(3).max(260)).min(1).max(5),
  firstSession: z.array(z.string().min(3).max(220)).max(4).default([]),
});
export type PlanDraftT = z.infer<typeof PlanDraft> & { builtAt: string };

const INSTRUCTION = `You are a senior coach helping a coach set up a coaching plan. <data> holds only labels, scores and short cleaned notes gathered before and during coaching. Never invent facts that are not in <data>.
Propose: a one-sentence goal in the coachee's own terms; what success would look like as behaviour, as what others would say, and as business impact; the best coaching type from allowedTypes; the best coaching model from allowedModels; why you chose these (2 to 4 short reasons that point at the data); and up to 3 questions for the first session.
Plain language, direct, no therapy, no diagnosis. Return JSON only: {"goal": "...", "behaviour": "...", "perception": "...", "impact": "...", "type": "<id from allowedTypes or null>", "model": "<id from allowedModels or null>", "why": ["..."], "firstSession": ["..."]}`;

/** Builds a draft plan from the needs analysis, other results, the goal so far and any first-session debrief. The coach accepts it or adjusts it. */
export async function buildPlan(deps: Deps, actor: Actor, coacheeId: string): Promise<PlanDraftT> {
  const { db, cipher } = deps;
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const { entities, clean } = await cleanerFor(deps, c.id);
  const rows = await db.select().from(questionnaireResponses).where(and(eq(questionnaireResponses.coacheeId, c.id), eq(questionnaireResponses.status, "completed"))).orderBy(desc(questionnaireResponses.completedAt));
  const results = await db.select().from(assessmentResults).where(eq(assessmentResults.coacheeId, c.id));
  const [goal] = await db.select().from(goals).where(and(eq(goals.coacheeId, c.id), eq(goals.status, "active"))).orderBy(desc(goals.createdAt)).limit(1);
  const sess = await db.select({ id: sessions.id, number: sessions.number }).from(sessions).where(eq(sessions.coacheeId, c.id)).orderBy(sessions.number);
  let firstDebrief: string | null = null;
  for (const s of sess) { const [d] = await db.select({ summary: debriefs.summary }).from(debriefs).where(eq(debriefs.sessionId, s.id)).limit(1); if (d) { firstDebrief = clean(d.summary); break; } }

  const questionnaires = rows.map((r) => {
    const def = getQuestionnaire(r.questionnaireId);
    const sc = (r.scores ?? {}) as { priorities?: string[]; domains?: { id: string; name: string; importance: number; satisfaction: number }[]; scales?: { name: string; band?: string; score: number }[]; areas?: { name: string; satisfaction: number }[] };
    return {
      tool: def?.name ?? r.questionnaireId,
      biggestGaps: (sc.priorities ?? []).slice(0, 3).map((id) => sc.domains?.find((d) => d.id === id)).filter(Boolean).map((d) => `${d!.name} (importance ${d!.importance}, satisfaction ${d!.satisfaction})`),
      scales: (sc.scales ?? []).map((s) => `${s.name}: ${s.band ?? s.score}`),
      lowestAreas: [...(sc.areas ?? [])].sort((a, b) => a.satisfaction - b.satisfaction).slice(0, 3).map((a) => `${a.name} ${a.satisfaction}/10`),
    };
  });
  if (!questionnaires.length && !results.length && !goal && !firstDebrief) throw new Error("There is nothing to build a plan from yet. Send the needs analysis first, or write a goal.");
  const models = await listModels(db, actor.userId);
  const payload = makeStructured({
    questionnaires,
    assessmentsAdded: [...new Set(results.map((r) => r.assessmentId))],
    goalSoFar: goal ? clean(goal.text) : null,
    firstSessionSummary: firstDebrief,
    allowedTypes: COACHING_TYPES.map((t) => ({ id: t.id, about: t.summary })),
    allowedModels: models.map((m) => ({ id: m.id, about: m.summary })),
  }, entities);
  const { text } = await runAi({ db, cipher, coachId: actor.userId, purpose: "plan", instruction: INSTRUCTION, providerOverride: deps.providerOverride, maxTokens: 1100, check: (t) => { const a = t.indexOf("{"), b = t.lastIndexOf("}"); let ok = false; try { ok = a >= 0 && b > a && PlanDraft.safeParse(JSON.parse(t.slice(a, b + 1))).success; } catch { ok = false; } if (!ok) throw new Error("The AI did not return a usable plan. Try again."); } }, { class: "structured_labels", payload });
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  const parsed = a >= 0 && b > a ? PlanDraft.safeParse(JSON.parse(text.slice(a, b + 1))) : null;
  if (!parsed?.success) throw new Error("The AI did not return a usable plan. Try again.");
  const d = parsed.data;
  if (d.type && !COACHING_TYPES.some((t) => t.id === d.type)) d.type = null;
  if (d.model && !models.some((m) => m.id === d.model)) d.model = null;
  const draft: PlanDraftT = { ...d, builtAt: new Date().toISOString() };
  await db.update(coachees).set({ planDraft: draft }).where(eq(coachees.id, c.id));
  await audit(db, { actorId: actor.userId, action: "plan.drafted", entity: "coachee", entityId: c.id, coacheeId: c.id });
  return draft;
}

/** The coach accepts the draft: it becomes the goal, type and model. Nothing is applied before this. */
export async function acceptPlan(db: Db, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const d = PlanDraft.safeParse(c.planDraft);
  if (!d.success) throw new Error("There is no plan waiting. Build one first.");
  await db.update(goals).set({ status: "replaced" }).where(and(eq(goals.coacheeId, c.id), eq(goals.status, "active")));
  await db.insert(goals).values({ coacheeId: c.id, text: d.data.goal, evidenceBehaviour: d.data.behaviour || null, evidencePerception: d.data.perception || null, evidenceImpact: d.data.impact || null });
  await db.update(coachees).set({ coachingType: d.data.type ?? c.coachingType, coachingModel: d.data.model ?? c.coachingModel, planDraft: null }).where(eq(coachees.id, c.id));
  await audit(db, { actorId: actor.userId, action: "plan.accepted", entity: "coachee", entityId: c.id, coacheeId: c.id });
}

export async function discardPlan(db: Db, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  await db.update(coachees).set({ planDraft: null }).where(eq(coachees.id, c.id));
}
