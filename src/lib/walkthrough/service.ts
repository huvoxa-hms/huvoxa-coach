import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/lib/db";
import { assessmentResults, goals, questionnaireResponses, assessmentResults as ar } from "@/lib/db/schema";
import { makeStructured, runAi } from "@/lib/ai/gateway";
import type { AiProvider } from "@/lib/ai/provider";
import { cleanerFor } from "@/lib/watch/advice";
import type { Cipher } from "@/lib/security/crypto";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";
import { audit } from "@/lib/security/audit";
import { sha256Hex } from "@/lib/security/crypto";
import { getAssessment } from "@/lib/assessments/registry";
import { catalogueItem } from "@/lib/assessments/catalogue";
import { buildStory } from "@/lib/assessments/story";
import { matchCombos, type ScoreSet } from "@/lib/assessments/combos";
import { wholePicture, type Gap } from "@/lib/assessments/whole";
import { getJobLevel } from "@/lib/model/job-levels";
import { zoneOf } from "@/lib/assessments/story";

type Deps = { db: Db; cipher: Cipher; providerOverride?: AiProvider };

/** Everything we know about one coachee that bears on reading their results. Newest score wins per scale. */
export async function loadWalkthrough(db: Db, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const rows = await db.select().from(assessmentResults).where(eq(assessmentResults.coacheeId, c.id)).orderBy(asc(assessmentResults.importedAt));
  const scores: ScoreSet = {};
  // Imported reports store scores by scale id ("excitable"); the walkthrough works in scale names ("Excitable"). Convert, keeping names as they are.
  for (const r of rows) {
    const plugin = getAssessment(r.assessmentId);
    const byId = new Map((plugin?.scales ?? []).map((s) => [s.id, s.name]));
    const named: Record<string, number> = {};
    for (const [k, v] of Object.entries(r.scores as Record<string, number>)) named[byId.get(k) ?? k] = v;
    scores[r.assessmentId] = { ...(scores[r.assessmentId] ?? {}), ...named };
  }
  const qs = await db.select().from(questionnaireResponses).where(and(eq(questionnaireResponses.coacheeId, c.id), eq(questionnaireResponses.status, "completed"))).orderBy(desc(questionnaireResponses.completedAt));
  const needs = qs.find((q) => q.questionnaireId === "needs-analysis");
  const sc = (needs?.scores ?? {}) as { domains?: Gap[]; priorities?: string[] };
  const gaps: Gap[] = sc.domains ?? [];
  const [goal] = await db.select().from(goals).where(and(eq(goals.coacheeId, c.id), eq(goals.status, "active"))).orderBy(desc(goals.createdAt)).limit(1);
  return { coachee: c, scores, gaps, priorities: sc.priorities ?? [], goal: goal?.text ?? null, role: { level: c.jobLevel, title: c.jobTitle } };
}

/** The coach enters scores from the full report (subscales, facets). They are saved as a new round, merged over the latest top-level scores. */
export async function saveDetailedScores(db: Db, actor: Actor, coacheeId: string, assessmentId: string, entered: Record<string, number>) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const plugin = getAssessment(assessmentId);
  if (!plugin) throw new Error("Unknown assessment");
  const rows = await db.select().from(ar).where(and(eq(ar.coacheeId, c.id), eq(ar.assessmentId, assessmentId))).orderBy(asc(ar.importedAt));
  const merged: Record<string, number> = {};
  const idName = new Map(plugin.scales.map((s) => [s.id, s.name]));
  for (const r of rows) for (const [k, v] of Object.entries(r.scores as Record<string, number>)) merged[idName.get(k) ?? k] = v;
  const known = new Set(plugin.scales.map((s) => s.name));
  for (const [k, v] of Object.entries(entered)) if (known.has(k) && Number.isFinite(v)) merged[k] = v;
  const check = plugin.validate(merged);
  if (check.issues.length) throw new Error(check.issues.join("; "));
  const [row] = await db.insert(ar).values({
    coacheeId: c.id, assessmentId, pluginVersion: plugin.version, importedBy: actor.userId,
    sourceHash: sha256Hex(JSON.stringify(merged) + Date.now()), label: "Detailed scores", scores: merged, validation: { ok: true, issues: [] },
  }).returning();
  await audit(db, { actorId: actor.userId, action: "assessment.imported", entity: "assessment_result", entityId: row!.id, coacheeId: c.id });
}

export const Explained = z.object({
  explain: z.string().min(10).max(900),
  connects: z.string().max(700).default(""),
  ask: z.array(z.string().min(3).max(240)).max(3).default([]),
  try: z.string().max(400).default(""),
});
export type ExplainedT = z.infer<typeof Explained>;

const INSTRUCTION = `You are a senior coach explaining a result to another coach, so they can use it in a conversation. <data> holds scores, short scale descriptions, the coachee's job level, a cleaned goal, what they said in a pre-coaching questionnaire, and what their other assessments show. Use only <data>. Never invent facts, scores or quotes, never diagnose.
Explain the focus scale for THIS coachee: what the score means in their job level, how it links to their other results, goal and questionnaire answers (say where they agree or disagree), what it means for the coaching model's stages, and how to coach it (scales marked stable are preferences: coach how it is used, not the score). Plain language, specific, no generic advice, no bullet lists inside strings.
Return JSON only: {"explain": "<120-170 words>", "connects": "<40-80 words on how it links to their other data>", "ask": ["<question for the coachee>", "<second question>"], "try": "<one specific experiment for their week, at their job level>"}`;

/** AI explanation of one scale, using everything we know about the coachee. Costs one credit on the managed option. */
export async function explainScale(deps: Deps, actor: Actor, coacheeId: string, input: { assessmentId: string; scale: string; target?: number; modelId?: string | null }): Promise<ExplainedT> {
  const { db, cipher } = deps;
  const w = await loadWalkthrough(db, actor, coacheeId);
  const score = w.scores[input.assessmentId]?.[input.scale];
  if (score === undefined) throw new Error("There is no score for that scale yet.");
  const { entities, clean } = await cleanerFor(deps, w.coachee.id);
  const story = buildStory({ assessmentId: input.assessmentId, scale: input.scale, score, target: input.target, modelId: input.modelId, role: w.role });
  const level = getJobLevel(w.role.level);
  const title = w.role.title ? clean(w.role.title) : null;

  const others = Object.entries(w.scores).flatMap(([aid, sc]) => {
    const plugin = getAssessment(aid);
    return Object.entries(sc).flatMap(([name, v]) => {
      const s = plugin?.scales.find((x) => x.name === name);
      if (!s || (aid === input.assessmentId && name === input.scale)) return [];
      const z = zoneOf((v - s.min) / (s.max - s.min));
      return z === "mid" ? [] : [`${catalogueItem(aid)?.name ?? aid}: ${name} ${z}`];
    });
  }).slice(0, 40);
  const combos = matchCombos(w.scores).filter((c) => [c.a, c.b].some((r) => r[0] === input.assessmentId && r[1] === input.scale)).slice(0, 3).map((c) => ({ title: c.title, tells: c.tells }));
  const picture = wholePicture(w.scores, w.gaps).slice(0, 4).map((t) => t.note).filter(Boolean);

  const payload = makeStructured({
    jobLevel: level?.name ?? null,
    jobTitle: title && title === w.role.title ? title : null,
    focus: {
      assessment: catalogueItem(input.assessmentId)?.name ?? input.assessmentId, scale: input.scale, score, range: [story.min, story.max], band: story.zone,
      aimAt: story.target, direction: story.direction, movability: story.move, about: story.about, looksLike: story.looks,
      themes: story.themes.map((t) => t.label), coachingModelStages: story.stages.filter((s) => s.specific).map((s) => `${s.label}: ${s.specific}`).slice(0, 3),
    },
    otherResultsHighOrLow: others,
    combinationsInvolvingThisScale: combos,
    questionnaire: w.gaps.map((g) => `${g.name}: importance ${g.importance}/10, satisfaction ${g.satisfaction}/10`),
    pictureNotes: picture,
    goal: clean(w.goal),
  }, entities);

  const { text } = await runAi({
    db, cipher, coachId: actor.userId, purpose: "explain", instruction: INSTRUCTION, providerOverride: deps.providerOverride, maxTokens: 800,
    check: (t) => { const a = t.indexOf("{"), b = t.lastIndexOf("}"); if (a < 0 || b <= a || !Explained.safeParse(JSON.parse(t.slice(a, b + 1))).success) throw new Error("The AI did not return a usable explanation. You were not charged. Try again."); },
  }, { class: "structured_labels", payload });
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  return Explained.parse(JSON.parse(text.slice(a, b + 1)));
}

// ---- Commitments made in the walkthrough ----
import { walkthroughPlans } from "@/lib/db/schema";

export type PlanFields = { moment: string; instead: string; will: string; see: string; say: string; who: string; ask: string; hard: string; then: string };

export async function savePlan(deps: { db: Db; cipher: Cipher }, actor: Actor, coacheeId: string, input: { assessmentId: string; scale: string; scoreFrom: number; aim: number; checkIn: string; plan: PlanFields }) {
  const c = await requireOwnCoachee(deps.db, actor, coacheeId);
  const [row] = await deps.db.insert(walkthroughPlans).values({
    coacheeId: c.id, assessmentId: input.assessmentId, scale: input.scale, scoreFrom: Math.round(input.scoreFrom), aim: Math.round(input.aim),
    checkIn: input.checkIn || null, planEnc: deps.cipher.encrypt(JSON.stringify(input.plan)),
  }).returning();
  await audit(deps.db, { actorId: actor.userId, action: "walkthrough.plan_saved", entity: "walkthrough_plan", entityId: row!.id, coacheeId: c.id });
  return row!;
}

export async function listPlans(deps: { db: Db; cipher: Cipher }, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(deps.db, actor, coacheeId);
  const rows = await deps.db.select().from(walkthroughPlans).where(and(eq(walkthroughPlans.coacheeId, c.id), eq(walkthroughPlans.status, "active"))).orderBy(desc(walkthroughPlans.createdAt));
  return rows.map((r) => {
    let plan: PlanFields | null = null;
    try { plan = JSON.parse(deps.cipher.decrypt(r.planEnc)) as PlanFields; } catch { /* unreadable: show without text */ }
    return { id: r.id, assessmentId: r.assessmentId, scale: r.scale, scoreFrom: r.scoreFrom, aim: r.aim, checkIn: r.checkIn, createdAt: r.createdAt, plan };
  });
}

export async function closePlan(db: Db, actor: Actor, coacheeId: string, planId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  await db.update(walkthroughPlans).set({ status: "done" }).where(and(eq(walkthroughPlans.id, planId), eq(walkthroughPlans.coacheeId, c.id)));
}
