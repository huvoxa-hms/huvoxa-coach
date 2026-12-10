"use server";
import { redirect } from "next/navigation";
import { requireCoach } from "@/lib/auth/session";
import { createFramework, saveRatings } from "@/lib/competencies/service";
import { db, fail, str } from "./common";

export async function createFrameworkAction(f: FormData) {
  const { actor } = await requireCoach();
  let id = "";
  try { id = (await createFramework(db(), actor.userId, str(f, "name"), str(f, "competencies"), str(f, "org") || null)).id; } catch (e) { return fail("/competencies", e); }
  redirect(`/competencies?fw=${id}`);
}

export async function saveRatingsAction(frameworkId: string, f: FormData) {
  const { actor } = await requireCoach();
  const ratings: Record<string, number> = {};
  for (const [k, v] of f.entries()) if (k.startsWith("r_") && typeof v === "string" && v) ratings[k.slice(2)] = Number(v);
  try { await saveRatings(db(), actor.userId, str(f, "session"), frameworkId, ratings); } catch (e) { return fail(`/competencies?fw=${frameworkId}`, e); }
  redirect(`/competencies?fw=${frameworkId}&saved=1`);
}
