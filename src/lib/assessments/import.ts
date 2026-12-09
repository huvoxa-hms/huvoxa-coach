import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { assessmentLicences, assessmentResults } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import { sha256Hex } from "@/lib/security/crypto";
import { resolveAssessment } from "@/lib/library/assessments";

export class LicenceRequired extends Error {
  constructor(assessmentId: string) {
    super(`You have not confirmed that you hold the licence for "${assessmentId}"`);
    this.name = "LicenceRequired";
  }
}
export class ImportInvalid extends Error {
  constructor(public readonly issues: string[]) {
    super(`Import rejected: ${issues.join("; ")}`);
    this.name = "ImportInvalid";
  }
}

export const LICENCE_STATEMENT_VERSION = "2026-12-v1";

/** The coach confirms they hold the licence. The app does not verify it (decision, Dec 2026). */
export async function confirmLicence(db: Db, coachId: string, assessmentId: string) {
  await db
    .insert(assessmentLicences)
    .values({ coachId, assessmentId, statementVersion: LICENCE_STATEMENT_VERSION })
    .onConflictDoUpdate({
      target: [assessmentLicences.coachId, assessmentLicences.assessmentId],
      set: { revokedAt: null, confirmedAt: new Date(), statementVersion: LICENCE_STATEMENT_VERSION },
    });
  await audit(db, { actorId: coachId, action: "licence.confirmed", entity: "assessment", entityId: assessmentId });
}

export async function hasLicence(db: Db, coachId: string, assessmentId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: assessmentLicences.id })
    .from(assessmentLicences)
    .where(and(eq(assessmentLicences.coachId, coachId), eq(assessmentLicences.assessmentId, assessmentId), isNull(assessmentLicences.revokedAt)))
    .limit(1);
  return !!row;
}

/** Coaches without the licence have no access to the assessment or its data. Scores arrive as data, then are validated. */
export async function importAssessment(db: Db, coachId: string, coacheeId: string, assessmentId: string, content: string) {
  const plugin = await resolveAssessment(db, coachId, assessmentId);
  if (!plugin) throw new ImportInvalid([`Unknown assessment "${assessmentId}"`]);
  if (!(await hasLicence(db, coachId, assessmentId))) throw new LicenceRequired(assessmentId);

  const parsed = plugin.parseImport(content);
  const check = plugin.validate(parsed.scores);
  const issues = [...parsed.issues, ...check.issues];
  if (issues.length > 0) throw new ImportInvalid(issues);

  const [row] = await db
    .insert(assessmentResults)
    .values({
      coacheeId, assessmentId, pluginVersion: plugin.version, importedBy: coachId,
      sourceHash: sha256Hex(content), scores: parsed.scores, validation: { ok: true, issues: [] },
    })
    .returning();
  await audit(db, { actorId: coachId, action: "assessment.imported", entity: "assessment_result", entityId: row!.id, coacheeId });
  return row!;
}
