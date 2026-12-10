"use server";
import { redirect } from "next/navigation";
import { requireCoach } from "@/lib/auth/session";
import { getCipher } from "@/lib/security/crypto";
import { acceptPlan, buildPlan, discardPlan } from "@/lib/plan/service";
import { db, fail } from "./common";

const tab = (id: string) => `/coachees/${id}?tab=plan`;

export async function buildPlanAction(coacheeId: string) {
  const { actor } = await requireCoach();
  try { await buildPlan({ db: db(), cipher: getCipher() }, actor, coacheeId); } catch (e) { return fail(tab(coacheeId), e); }
  redirect(tab(coacheeId));
}
export async function acceptPlanAction(coacheeId: string) {
  const { actor } = await requireCoach();
  try { await acceptPlan(db(), actor, coacheeId); } catch (e) { return fail(tab(coacheeId), e); }
  redirect(tab(coacheeId));
}
export async function discardPlanAction(coacheeId: string) {
  const { actor } = await requireCoach();
  try { await discardPlan(db(), actor, coacheeId); } catch (e) { return fail(tab(coacheeId), e); }
  redirect(tab(coacheeId));
}
