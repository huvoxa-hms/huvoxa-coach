import { syncMilestones } from "@/lib/plan/service";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import {
  assessmentResults, briefings, coachees, commitments, debriefs, experimentCheckins, goals, missedItems, questions, sessions,
} from "@/lib/db/schema";
import { highlights } from "@/lib/assessments/registry";
import { resolveAssessment } from "@/lib/library/assessments";
import { hiddenIds } from "@/lib/library/questions";
import { lensForDb } from "@/lib/model/custom-models";
import { proposeLayer, type Layer } from "@/lib/model/layers";

/**
 * The briefing is built by rules from stored data, not by the AI (rules first, LLM only where judgement is needed).
 * Everything in it uses neutral labels, so it is also safe to show to supervisors in de-identified form.
 */
export async function buildBriefing(db: Db, coachId: string, sessionId: string) {
  const [s] = await db.select().from(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.coachId, coachId))).limit(1);
  if (!s) throw new Error("Session not found");
  const [c] = await db.select().from(coachees).where(eq(coachees.id, s.coacheeId)).limit(1);
  if (!c) throw new Error("Coachee not found");

  const [goal] = await db.select().from(goals).where(and(eq(goals.coacheeId, c.id), eq(goals.status, "active"))).orderBy(desc(goals.createdAt)).limit(1);
  const open = await db.select().from(commitments).where(and(eq(commitments.coacheeId, c.id), eq(commitments.status, "open")));
  const kept = await db.select().from(commitments).where(and(eq(commitments.coacheeId, c.id), eq(commitments.status, "kept")));
  // "Nothing identified as missed in the debrief is lost. It becomes the first item in the next briefing."
  const missed = await db.select().from(missedItems).where(and(eq(missedItems.coacheeId, c.id), isNull(missedItems.resolvedInSessionId))).orderBy(missedItems.createdAt);

  await syncMilestones(db, c.id);
  const [fresh] = await db.select().from(coachees).where(eq(coachees.id, c.id)).limit(1);
  const layer = proposeLayer({
    contractAgreed: !!(fresh ?? c).contractAgreedAt,
    goalAgreed: !!goal,
    evidenceOfSuccessAgreed: !!(goal?.evidenceBehaviour && goal.evidencePerception && goal.evidenceImpact),
    driversExplored: !!(fresh ?? c).driversExploredAt,
    openExperiments: open.length,
    keptExperiments: kept.length,
  });
  const currentLayer: Layer = s.layerOverridden && s.currentLayer ? s.currentLayer : layer.layer;

  // Assessment highlights: scores only. Statements appear only when a framework has been approved.
  const results = await db.select().from(assessmentResults).where(eq(assessmentResults.coacheeId, c.id)).orderBy(desc(assessmentResults.importedAt));
  const assessmentHighlights: { assessment: string; scaleId: string; scaleName: string; score: number; band: "high" | "low" }[] = [];
  for (const r of results) {
    const plugin = await resolveAssessment(db, coachId, r.assessmentId);
    if (plugin) assessmentHighlights.push(...highlights(plugin, r.scores).slice(0, 3).map((h) => ({ assessment: plugin.name, ...h })));
  }

  // Questions: this layer's, with last session's missed ones first.
  const [prev] = await db
    .select({ qc: debriefs.questionCoverage })
    .from(debriefs)
    .innerJoin(sessions, eq(sessions.id, debriefs.sessionId))
    .where(eq(sessions.coacheeId, c.id))
    .orderBy(desc(debriefs.createdAt))
    .limit(1);
  const missedIds = new Set(((prev?.qc ?? []) as { questionId: string; asked: boolean }[]).filter((q) => !q.asked).map((q) => q.questionId));
  const pool = await db.select().from(questions).where(and(eq(questions.layer, currentLayer), eq(questions.active, true)));
  const hidden = await hiddenIds(db, coachId);
  const mine = pool.filter((q) => (!q.ownerCoachId || q.ownerCoachId === coachId) && !hidden.has(q.id));
  mine.sort((a, b) => Number(missedIds.has(b.id)) - Number(missedIds.has(a.id)));
  const keyQuestions = mine.slice(0, 6).map((q) => ({ id: q.id, text: q.text, checkpoint: q.checkpoint }));

  // What the coachee reported between sessions (outcome only).
  const cks = await db.select().from(experimentCheckins).where(eq(experimentCheckins.coacheeId, c.id)).orderBy(desc(experimentCheckins.createdAt));
  const lastOutcome = new Map<string, string>();
  for (const k of cks) if (!lastOutcome.has(k.commitmentId)) lastOutcome.set(k.commitmentId, k.outcome);

  const content = {
    coacheeLabel: c.label,
    currentLayer,
    layerReason: s.layerOverridden ? "Set by you" : layer.reason,
    goal: goal ? { text: goal.text, behaviour: goal.evidenceBehaviour, perception: goal.evidencePerception, impact: goal.evidenceImpact } : null,
    carriedOver: missed.map((m) => ({ id: m.id, kind: m.kind, text: m.text })),
    commitments: [...open, ...kept].map((x) => ({ trigger: x.trigger, action: x.action, status: x.status, reported: lastOutcome.get(x.id) ?? null })),
    assessmentHighlights,
    keyQuestions,
    modelLens: await lensForDb(db, c.coachingModel, currentLayer),
    boundaryReminder: await boundaryReminder(db, c.id),
  };

  await db.insert(briefings).values({ sessionId, content }).onConflictDoUpdate({ target: briefings.sessionId, set: { content, generatedAt: new Date() } });
  if (s.status === "planned") await db.update(sessions).set({ status: "briefed", currentLayer }).where(eq(sessions.id, sessionId));
  return content;
}

async function boundaryReminder(db: Db, coacheeId: string): Promise<string | null> {
  const [prev] = await db
    .select({ flags: debriefs.boundaryFlags })
    .from(debriefs)
    .innerJoin(sessions, eq(sessions.id, debriefs.sessionId))
    .where(eq(sessions.coacheeId, coacheeId))
    .orderBy(desc(debriefs.createdAt))
    .limit(1);
  const flags = (prev?.flags ?? []) as { suggested_step?: string; suggestedStep?: string }[];
  if (flags.length === 0) return null;
  const steps = flags.map((f) => f.suggested_step ?? f.suggestedStep ?? "contract");
  if (steps.includes("refer")) return "Last session moved into territory that may need a referral. Consider suggesting a qualified professional, and take it to supervision.";
  if (steps.includes("supervision")) return "Last session moved toward personal territory. Take it to supervision before going there again.";
  return "Last session moved toward personal or therapeutic territory. Contract before going there again, or refer.";
}
