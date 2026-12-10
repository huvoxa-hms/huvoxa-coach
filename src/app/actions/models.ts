"use server";
import { redirect } from "next/navigation";
import { requireCoach } from "@/lib/auth/session";
import { createModel, deleteModel } from "@/lib/model/custom-models";
import { db, fail, str } from "./common";

export async function createModelAction(f: FormData) {
  const { actor } = await requireCoach();
  try { await createModel(db(), actor.userId, str(f, "name"), str(f, "summary"), str(f, "stages"), str(f, "org") || null); } catch (e) { return fail("/models", e); }
  redirect("/models?saved=1");
}

export async function deleteModelAction(id: string) {
  const { actor } = await requireCoach();
  try { await deleteModel(db(), actor.userId, id); } catch (e) { return fail("/models", e); }
  redirect("/models?saved=1");
}
