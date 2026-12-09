import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { assessmentLicences, customAssessments, frameworkRequests } from "@/lib/db/schema";
import { createPercentilePlugin } from "@/lib/assessments/percentile-plugin";
import { getAssessment } from "@/lib/assessments/registry";
import type { AssessmentPlugin } from "@/lib/assessments/types";
import { LICENCE_STATEMENT_VERSION } from "@/lib/assessments/import";
import { audit } from "@/lib/security/audit";
import type { Actor } from "@/lib/security/access";

/**
 * Open assessment library (spec s20). A coach can add their own assessment, if they confirm they are licensed and
 * accredited for it. It works on percentile scores per scale. Until its interpretation framework is reviewed and approved
 * the app shows raw scores only and gives no AI interpretation. A custom assessment is visible only to its owner.
 */
const PREFIX = "custom-";
export const isCustomId = (id: string) => id.startsWith(PREFIX);

export function pluginFromRow(r: typeof customAssessments.$inferSelect): AssessmentPlugin {
  return createPercentilePlugin({ id: `${PREFIX}${r.id}`, name: r.name, publisher: r.publisher || "Coach-added", version: "custom-1", scales: r.scales, frameworkStatus: "draft" });
}

/** Built-in first, then the coach's own. Another coach's custom assessment is never returned. */
export async function resolveAssessment(db: Db, coachId: string, id: string): Promise<AssessmentPlugin | undefined> {
  const builtIn = getAssessment(id);
  if (builtIn) return builtIn;
  if (!isCustomId(id)) return undefined;
  const [r] = await db.select().from(customAssessments).where(and(eq(customAssessments.id, id.slice(PREFIX.length)), eq(customAssessments.coachId, coachId))).limit(1);
  return r ? pluginFromRow(r) : undefined;
}

export async function listCustom(db: Db, coachId: string) {
  return (await db.select().from(customAssessments).where(eq(customAssessments.coachId, coachId)).orderBy(desc(customAssessments.createdAt))).map(pluginFromRow);
}

export async function createCustomAssessment(db: Db, actor: Actor, input: { name: string; publisher: string; scales: string; licence: boolean }) {
  if (actor.role !== "coach") throw new Error("Only coaches can add assessments");
  if (!input.licence) throw new Error("Confirm that you are licensed and accredited to use this assessment. Without that you cannot add it.");
  const name = input.name.trim();
  if (name.length < 2 || name.length > 100) throw new Error("Give the assessment a name");
  const scales = [...new Set(input.scales.split(/[\n,;]/).map((s) => s.trim()).filter(Boolean))];
  if (scales.length < 2 || scales.length > 60) throw new Error("List between 2 and 60 scales, separated by commas or new lines");
  if (scales.some((s) => s.length > 60)) throw new Error("A scale name is too long");
  const [row] = await db.insert(customAssessments).values({ coachId: actor.userId, name, publisher: input.publisher.trim().slice(0, 100), scales, licenceConfirmedAt: new Date() }).returning();
  const id = `${PREFIX}${row!.id}`;
  await db.insert(assessmentLicences).values({ coachId: actor.userId, assessmentId: id, statementVersion: LICENCE_STATEMENT_VERSION });
  await audit(db, { actorId: actor.userId, action: "custom_assessment.created", entity: "assessment", entityId: id });
  return pluginFromRow(row!);
}

export async function deleteCustomAssessment(db: Db, actor: Actor, id: string) {
  if (!isCustomId(id)) throw new Error("Only your own assessments can be removed");
  const done = await db.delete(customAssessments).where(and(eq(customAssessments.id, id.slice(PREFIX.length)), eq(customAssessments.coachId, actor.userId))).returning();
  if (!done[0]) throw new Error("Assessment not found");
  await db.delete(assessmentLicences).where(and(eq(assessmentLicences.coachId, actor.userId), eq(assessmentLicences.assessmentId, id)));
  await audit(db, { actorId: actor.userId, action: "custom_assessment.deleted", entity: "assessment", entityId: id });
}

/** Asks the developer to build and check an interpretation framework for a tool. */
export async function requestFramework(db: Db, actor: Actor, input: { toolName: string; assessmentId?: string; note: string }) {
  if (actor.role !== "coach") throw new Error("Only coaches can make requests");
  const toolName = input.toolName.trim();
  if (!toolName) throw new Error("Name the tool");
  await db.insert(frameworkRequests).values({ coachId: actor.userId, assessmentId: input.assessmentId ?? null, toolName, note: input.note.trim().slice(0, 1000) });
  await audit(db, { actorId: actor.userId, action: "framework.requested", entity: "assessment", entityId: input.assessmentId ?? toolName });
}
