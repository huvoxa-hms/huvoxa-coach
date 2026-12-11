"use server";
import { redirect } from "next/navigation";
import { blockDemo } from "@/lib/demo/guard";
import { requireAdmin, requireCoach } from "@/lib/auth/session";
import { adjustPool, createOrganisation, inviteMember, removeMember, setSeatLimit } from "@/lib/team/service";
import { sendEmail } from "@/lib/email";
import { db, fail, str } from "./common";

export async function createOrganisationAction(f: FormData) {
  await blockDemo();
  const a = await requireAdmin();
  try { await createOrganisation(db(), a, str(f, "name"), str(f, "owner"), Number(str(f, "seats") || 3)); } catch (e) { return fail("/admin", e); }
  redirect("/admin?saved=1");
}
export async function setSeatsAction(orgId: string, f: FormData) {
  await blockDemo();
  const a = await requireAdmin();
  try { await setSeatLimit(db(), a, orgId, Number(str(f, "seats"))); } catch (e) { return fail("/admin", e); }
  redirect("/admin?saved=1");
}

export async function adjustPoolAction(orgId: string, f: FormData) {
  await blockDemo();
  const a = await requireAdmin();
  try { await adjustPool(db(), a, orgId, Number(str(f, "amount")), str(f, "reason")); } catch (e) { return fail("/admin", e); }
  redirect("/admin?saved=1");
}

export async function inviteMemberAction(orgId: string, f: FormData) {
  await blockDemo();
  const { actor, email } = await requireCoach();
  const to = str(f, "email");
  try { await inviteMember(db(), { id: actor.userId, email }, orgId, to); } catch (e) { return fail(`/team?org=${orgId}`, e); }
  try {
    if (process.env.RESEND_API_KEY) await sendEmail({ to, subject: "You are invited to a Huvoxa Coach team", text: `You have been added to a coaching team on Huvoxa Coach. Your coachees and sessions stay private to you; the team owner sees only counts.\n\nCreate your account with this email address:\n${(process.env.APP_URL ?? "").replace(/\/$/, "")}/signup` });
  } catch { /* the invitation is saved either way */ }
  redirect(`/team?org=${orgId}&saved=1`);
}
export async function removeMemberAction(orgId: string, memberEmail: string) {
  await blockDemo();
  const { actor, email } = await requireCoach();
  try { await removeMember(db(), { id: actor.userId, email }, orgId, memberEmail); } catch (e) { return fail(`/team?org=${orgId}`, e); }
  redirect(`/team?org=${orgId}&saved=1`);
}
