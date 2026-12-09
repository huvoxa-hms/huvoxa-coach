"use server";
import { redirect } from "next/navigation";
import { requireCoach } from "@/lib/auth/session";
import { addQuestion, deleteQuestion, setHidden, updateQuestion } from "@/lib/library/questions";
import { createCustomAssessment, deleteCustomAssessment, requestFramework } from "@/lib/library/assessments";
import { db, fail, str } from "./common";

const q = (f: FormData) => ({ layer: str(f, "layer"), checkpoint: str(f, "checkpoint"), text: str(f, "text"), intent: str(f, "intent") });

export async function addQuestionAction(f: FormData) {
  const { actor } = await requireCoach();
  try { await addQuestion(db(), actor, q(f)); } catch (e) { return fail("/library", e); }
  redirect("/library?saved=1");
}
export async function updateQuestionAction(id: string, f: FormData) {
  const { actor } = await requireCoach();
  try { await updateQuestion(db(), actor, id, q(f)); } catch (e) { return fail("/library", e); }
  redirect("/library?saved=1");
}
export async function deleteQuestionAction(id: string) {
  const { actor } = await requireCoach();
  try { await deleteQuestion(db(), actor, id); } catch (e) { return fail("/library", e); }
  redirect("/library");
}
export async function toggleQuestionAction(id: string, hide: boolean) {
  const { actor } = await requireCoach();
  try { await setHidden(db(), actor, id, hide); } catch (e) { return fail("/library", e); }
  redirect("/library");
}
export async function createAssessmentAction(f: FormData) {
  const { actor } = await requireCoach();
  try { await createCustomAssessment(db(), actor, { name: str(f, "name"), publisher: str(f, "publisher"), scales: String(f.get("scales") ?? ""), licence: f.get("licence") === "on" }); } catch (e) { return fail("/library", e); }
  redirect("/library?saved=1");
}
export async function deleteAssessmentAction(id: string) {
  const { actor } = await requireCoach();
  try { await deleteCustomAssessment(db(), actor, id); } catch (e) { return fail("/library", e); }
  redirect("/library");
}
export async function requestFrameworkAction(f: FormData) {
  const { actor } = await requireCoach();
  try { await requestFramework(db(), actor, { toolName: str(f, "toolName"), assessmentId: str(f, "assessmentId") || undefined, note: str(f, "note") }); } catch (e) { return fail("/library", e); }
  redirect("/library?requested=1");
}
