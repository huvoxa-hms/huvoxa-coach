import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { coachProfiles } from "@/lib/db/schema";
import { getAuth } from "./index";
import { isAdminEmail } from "@/lib/admin/admin";
import type { Actor } from "@/lib/security/access";

/** The signed-in coach, or a redirect to sign in / onboarding. Use at the top of every protected page and action. */
export async function requireCoach(): Promise<{ actor: Actor; name: string; email: string }> {
  const h = await headers();
  const s = await getAuth().api.getSession({ headers: h });
  if (!s) redirect("/login");
  const [p] = await getDb().select().from(coachProfiles).where(eq(coachProfiles.userId, s.user.id)).limit(1);
  if (!p || !p.registrationAcceptedAt) redirect("/onboarding");
  if (p.role === "supervisor") redirect("/supervisor");
  if (p.suspendedAt) redirect("/suspended");
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  return { actor: { userId: s.user.id, role: p.role, ip }, name: s.user.name, email: s.user.email };
}

/** For the onboarding page only: signed in, but the profile may not exist yet. */
export async function requireUser() {
  const s = await getAuth().api.getSession({ headers: await headers() });
  if (!s) redirect("/login");
  return s.user;
}

/** For supervisor pages: signed in with a supervisor profile. Coaches are sent to their own dashboard. */
export async function requireSupervisor(): Promise<{ actor: Actor; name: string }> {
  const h = await headers();
  const s = await getAuth().api.getSession({ headers: h });
  if (!s) redirect("/login");
  const [p] = await getDb().select().from(coachProfiles).where(eq(coachProfiles.userId, s.user.id)).limit(1);
  if (!p || p.role !== "supervisor") redirect("/dashboard");
  return { actor: { userId: s.user.id, role: "supervisor", ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null }, name: s.user.name };
}


/** Administrators only (email listed in ADMIN_EMAILS). Everyone else goes back to their dashboard. */
export async function requireAdmin() {
  const s = await getAuth().api.getSession({ headers: await headers() });
  if (!s) redirect("/login");
  if (!isAdminEmail(s.user.email)) redirect("/dashboard");
  return { id: s.user.id, email: s.user.email, name: s.user.name };
}
