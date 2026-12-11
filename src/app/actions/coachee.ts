"use server";
import { getType } from "@/lib/model/coaching-types";
import { blockDemo } from "@/lib/demo/guard";
import { getJobLevel } from "@/lib/model/job-levels";
import { and, eq } from "drizzle-orm";
import { listModels } from "@/lib/model/custom-models";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { coachees, coachProfiles, goals, sessions } from "@/lib/db/schema";
import { requireCoach, requireUser } from "@/lib/auth/session";
import { requireOwnCoachee } from "@/lib/security/access";
import { getCipher } from "@/lib/security/crypto";
import { addVaultEntity } from "@/lib/privacy/vault";
import { importAssessment } from "@/lib/assessments/import";
import { resolveAssessment } from "@/lib/library/assessments";
import { extractScalesFromText, pdfToText } from "@/lib/assessments/pdf-extract";
import { requiredScales } from "@/lib/assessments/types";
import { getStorage } from "@/lib/pipeline/byo-storage";

import { deleteCoachee } from "@/lib/retention/coachee";
import { audit } from "@/lib/security/audit";
import { applyInviteOnOnboarding } from "@/lib/admin/admin";
import { db, fail, str } from "./common";

const AGREEMENT_VERSION = "2026-12-v1";

export async function completeOnboarding(f: FormData) {
  const user = await requireUser();
  const need = ["agreement", "ethics", "notSafety"];
  if (need.some((k) => f.get(k) !== "on")) return fail("/onboarding", new Error("Please confirm all three statements to continue"));
  const standards = ["ICF", ...(f.get("hpcsa") === "on" ? ["HPCSA"] : [])];
  await db().insert(coachProfiles).values({
    userId: user.id, role: "coach", registrationAcceptedAt: new Date(), agreementVersion: AGREEMENT_VERSION,
    ethicsAcknowledgedAt: new Date(), notSafetyToolAcknowledgedAt: new Date(), standards, hpcsaRegistered: f.get("hpcsa") === "on",
  }).onConflictDoUpdate({
    target: coachProfiles.userId,
    set: { registrationAcceptedAt: new Date(), agreementVersion: AGREEMENT_VERSION, ethicsAcknowledgedAt: new Date(), notSafetyToolAcknowledgedAt: new Date(), standards, hpcsaRegistered: f.get("hpcsa") === "on" },
  });
  await applyInviteOnOnboarding(db(), user.id, user.email);
  await audit(db(), { actorId: user.id, action: "registration.accepted", entity: "coach_profile", entityId: user.id, meta: { version: AGREEMENT_VERSION } });
  redirect("/dashboard");
}

/** Creates a coachee. The real name and details go into the encrypted vault. The coachee row holds only a neutral label. */
export async function createCoachee(f: FormData) {
  const { actor } = await requireCoach();
  let id: string;
  try {
    const name = str(f, "name");
    if (!name) throw new Error("Enter the coachee's name");
    const existing = await db().select({ label: coachees.label }).from(coachees).where(eq(coachees.coachId, actor.userId));
    const letter = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[existing.length] ?? String(existing.length + 1);
    const label = `Coachee ${letter}`;
    const type = str(f, "type");
    const [c] = await db().insert(coachees).values({ coachId: actor.userId, label, coachingType: getType(type) ? type : null, jobTitle: str(f, "role") || null, jobLevel: getJobLevel(str(f, "level")) ? str(f, "level") : null }).returning();
    id = c!.id;
    const cipher = getCipher();
    await addVaultEntity(db(), cipher, id, { kind: "person", value: name, label });
    if (str(f, "company")) await addVaultEntity(db(), cipher, id, { kind: "organisation", value: str(f, "company"), label: "Company X" });
    if (str(f, "sponsor")) await addVaultEntity(db(), cipher, id, { kind: "person", value: str(f, "sponsor"), label: "Sponsor" });
    if (str(f, "place")) await addVaultEntity(db(), cipher, id, { kind: "place", value: str(f, "place"), label: "Place 1" });
    if (str(f, "role")) await addVaultEntity(db(), cipher, id, { kind: "role", value: str(f, "role"), label: "Role 1" });
    let n = 1;
    for (const t of str(f, "team").split(",").map((s) => s.trim()).filter(Boolean)) await addVaultEntity(db(), cipher, id, { kind: "person", value: t, label: `Team member ${n++}` });
    await audit(db(), { actorId: actor.userId, action: "coachee.created", entity: "coachee", entityId: id, coacheeId: id, ip: actor.ip });
  } catch (e) {
    return fail("/coachees/new", e);
  }
  redirect(`/coachees/${id}?tab=plan`);
}

export async function addName(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  try {
    await requireOwnCoachee(db(), actor, coacheeId);
    const kind = str(f, "kind") as "person" | "organisation" | "place" | "role" | "other";
    if (!str(f, "value")) throw new Error("Enter the name");
    await addVaultEntity(db(), getCipher(), coacheeId, { kind, value: str(f, "value") });
  } catch (e) {
    return fail(`/coachees/${coacheeId}?tab=setup`, e);
  }
  revalidatePath(`/coachees/${coacheeId}`);
  redirect(`/coachees/${coacheeId}?tab=setup`);
}

export async function saveGoal(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  try {
    await requireOwnCoachee(db(), actor, coacheeId);
    if (!str(f, "text")) throw new Error("Describe the goal");
    await db().update(goals).set({ status: "replaced" }).where(and(eq(goals.coacheeId, coacheeId), eq(goals.status, "active")));
    await db().insert(goals).values({
      coacheeId, text: str(f, "text"), evidenceBehaviour: str(f, "behaviour") || null,
      evidencePerception: str(f, "perception") || null, evidenceImpact: str(f, "impact") || null,
    });
  } catch (e) {
    return fail(`/coachees/${coacheeId}?tab=plan`, e);
  }
  redirect(`/coachees/${coacheeId}?tab=plan`);
}

export async function setMilestones(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  try {
    const c = await requireOwnCoachee(db(), actor, coacheeId);
    await db().update(coachees).set({
      contractAgreedAt: f.get("contract") === "on" ? (c.contractAgreedAt ?? new Date()) : null,
      driversExploredAt: f.get("drivers") === "on" ? (c.driversExploredAt ?? new Date()) : null,
    }).where(eq(coachees.id, coacheeId));
  } catch (e) {
    return fail(`/coachees/${coacheeId}?tab=plan`, e);
  }
  redirect(`/coachees/${coacheeId}?tab=plan`);
}

export type PdfRead = { error?: string; assessmentId?: string; rows?: { id: string; name: string; value: number | null }[]; found?: number; total?: number };

/** Step 1 of the PDF import: read the numbers out of the report in memory, then show them for checking. The PDF is never stored. */
export async function readPdfAction(_prev: PdfRead, f: FormData): Promise<PdfRead> {
  const { actor } = await requireCoach();
  try {
    const assessmentId = str(f, "assessment");
    const plugin = await resolveAssessment(db(), actor.userId, assessmentId);
    if (!plugin) return { error: "Unknown assessment" };
    const file = f.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "Choose the PDF report" };
    if (file.size > 15 * 1024 * 1024) return { error: "That PDF is too large (limit 15 MB)" };
    const text = await pdfToText(new Uint8Array(await file.arrayBuffer()));
    if (text.trim().length < 50) return { error: "No readable text found. A scanned (image) PDF cannot be read: type the scores in instead." };
    const r = extractScalesFromText(text, plugin);
    if (r.found === 0) return { error: "No scale scores were found in this PDF. Type the scores in instead." };
    return { assessmentId, found: r.found, total: r.total, rows: requiredScales(plugin).map((s) => ({ id: s.id, name: s.name, value: r.scores[s.id] ?? null })) };
  } catch {
    return { error: "This PDF could not be read. Type the scores in instead." };
  }
}

export async function createSessionAction(coacheeId: string) {
  const { actor } = await requireCoach();
  let id: string;
  try {
    await requireOwnCoachee(db(), actor, coacheeId);
    const all = await db().select({ n: sessions.number }).from(sessions).where(eq(sessions.coacheeId, coacheeId));
    const [s] = await db().insert(sessions).values({ coachId: actor.userId, coacheeId, number: Math.max(0, ...all.map((x) => x.n)) + 1 }).returning();
    id = s!.id;
  } catch (e) {
    return fail(`/coachees/${coacheeId}?tab=sessions`, e);
  }
  redirect(`/sessions/${id}`);
}

export async function deleteCoacheeAction(coacheeId: string, f: FormData) {
  await blockDemo();
  const { actor } = await requireCoach();
  try {
    if (str(f, "confirm") !== "DELETE") throw new Error('Type DELETE to confirm');
    await deleteCoachee(db(), getStorage(db(), getCipher()), actor.userId, coacheeId);
  } catch (e) {
    return fail(`/coachees/${coacheeId}`, e);
  }
  redirect("/dashboard");
}

/** Job title and level, so examples and impact are specific to the coachee's role. */
export async function setJobAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  try {
    await requireOwnCoachee(db(), actor, coacheeId);
    const level = str(f, "level");
    if (level && !getJobLevel(level)) throw new Error("Choose a level from the list");
    await db().update(coachees).set({ jobTitle: str(f, "title").slice(0, 120) || null, jobLevel: level || null }).where(eq(coachees.id, coacheeId));
  } catch (e) {
    return fail(`/coachees/${coacheeId}?tab=setup`, e);
  }
  redirect(`/coachees/${coacheeId}?tab=setup`);
}

export async function setCoachingTypeAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  try {
    await requireOwnCoachee(db(), actor, coacheeId);
    const t = str(f, "type");
    if (t && !getType(t)) throw new Error("Choose a type from the list");
    await db().update(coachees).set({ coachingType: t || null }).where(eq(coachees.id, coacheeId));
  } catch (e) {
    return fail(`/coachees/${coacheeId}?tab=plan`, e);
  }
  redirect(`/coachees/${coacheeId}?tab=plan`);
}

export async function setCoachingModelAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  try {
    await requireOwnCoachee(db(), actor, coacheeId);
    const m = str(f, "model");
    if (!(await listModels(db(), actor.userId)).some((x) => x.id === m)) throw new Error("Choose a model from the list");
    await db().update(coachees).set({ coachingModel: m }).where(eq(coachees.id, coacheeId));
  } catch (e) {
    return fail(`/coachees/${coacheeId}?tab=plan`, e);
  }
  redirect(`/coachees/${coacheeId}?tab=plan`);
}

/** Loads a filled-in example coachee so every screen can be seen with data. Marked as an example and removable in one click. */
export async function loadExampleAction() {
  const { actor } = await requireCoach();
  let id: string;
  try {
    const { loadExampleCoachee } = await import("@/lib/demo/example");
    id = await loadExampleCoachee(db(), getCipher(), actor);
  } catch (e) {
    return fail("/dashboard", e);
  }
  redirect(`/coachees/${id}`);
}

export async function removeExampleAction(coacheeId: string) {
  await blockDemo();
  const { actor } = await requireCoach();
  try {
    const c = await requireOwnCoachee(db(), actor, coacheeId);
    if (c.status !== "example") throw new Error("Only the example coachee can be removed this way");
    const { MemoryStorage } = await import("@/lib/pipeline/storage");
    await deleteCoachee(db(), new MemoryStorage(), actor.userId, coacheeId);
  } catch (e) {
    return fail("/dashboard", e);
  }
  redirect("/dashboard");
}

/** Step 2: the coach has checked or corrected the numbers; they are saved as a normal import. */
export async function confirmPdfImportAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  try {
    await requireOwnCoachee(db(), actor, coacheeId);
    const assessmentId = str(f, "assessment");
    const plugin = await resolveAssessment(db(), actor.userId, assessmentId);
    if (!plugin) throw new Error("Unknown assessment");
    const lines = requiredScales(plugin).map((s) => `${s.name},${str(f, `s_${s.id}`)}`).filter((l) => !l.endsWith(","));
    if (!lines.length) throw new Error("No scores to save");
    await importAssessment(db(), actor.userId, coacheeId, assessmentId, "scale,score\n" + lines.join("\n"), str(f, "label"));
  } catch (e) {
    return fail(`/coachees/${coacheeId}?tab=insights`, e);
  }
  redirect(`/coachees/${coacheeId}?tab=insights#results`);
}

export async function bookSessionAction(coacheeId: string, f: FormData) {
  const { actor } = await requireCoach();
  let id: string;
  try {
    const { bookSession } = await import("@/lib/schedule/service");
    const sid = String(f.get("sessionId") ?? "") || undefined;
    id = (await bookSession(db(), actor, coacheeId, { local: String(f.get("when") ?? ""), timezone: String(f.get("tz") ?? ""), minutes: Number(f.get("minutes") ?? 60), place: String(f.get("place") ?? ""), sessionId: sid })).sessionId;
  } catch (e) {
    return fail(`/coachees/${coacheeId}?tab=sessions`, e);
  }
  void id;
  redirect(`/coachees/${coacheeId}?tab=sessions&booked=1`);
}
