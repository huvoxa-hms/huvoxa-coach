import { and, desc, eq, isNotNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { assessmentResults } from "@/lib/db/schema";
import { getAssessment } from "@/lib/assessments/registry";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";
import { audit } from "@/lib/security/audit";
import { openAccess } from "./coachee-app";

/** The coach chooses which assessment results the coachee can see in their own app (My reports). Withdrawing hides it again. */
export async function setResultShared(db: Db, actor: Actor, coacheeId: string, resultId: string, shared: boolean) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const r = await db.update(assessmentResults).set({ sharedWithCoacheeAt: shared ? new Date() : null })
    .where(and(eq(assessmentResults.id, resultId), eq(assessmentResults.coacheeId, c.id))).returning({ id: assessmentResults.id });
  if (!r.length) throw new Error("Result not found");
  await audit(db, { actorId: actor.userId, action: shared ? "assessment_result.shared_with_coachee" : "assessment_result.withdrawn_from_coachee", entity: "assessment_result", entityId: resultId, coacheeId: c.id });
}

export type SharedResult = { id: string; name: string; label: string | null; at: Date; scales: { name: string; score: number; max: number }[] };

export async function sharedResultsForCoachee(db: Db, token: string): Promise<SharedResult[]> {
  const o = await openAccess(db, token);
  if (!o) return [];
  const rows = await db.select().from(assessmentResults).where(and(eq(assessmentResults.coacheeId, o.coachee.id), isNotNull(assessmentResults.sharedWithCoacheeAt))).orderBy(desc(assessmentResults.importedAt));
  return rows.map((r) => {
    const p = getAssessment(r.assessmentId);
    const scales = p ? p.scales.filter((s) => r.scores[s.id] !== undefined).map((s) => ({ name: s.name, score: r.scores[s.id]!, max: s.max })) : Object.entries(r.scores).map(([k, v]) => ({ name: k, score: v, max: 100 }));
    return { id: r.id, name: p?.name ?? r.assessmentId, label: r.label, at: r.sharedWithCoacheeAt ?? r.importedAt, scales };
  });
}
