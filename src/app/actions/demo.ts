"use server";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { demoKind, DEMO_COACH_EMAIL } from "@/lib/demo/access";
import { demoCoacheeLink, demoPassword, ensureDemoCoach } from "@/lib/demo/provision";

/**
 * Sign in to the public demo with no password and no email link.
 * Coach: signs the visitor in as the shared demo coach. Coachee: opens the demo coachee's own phone page.
 * Returns where to go; the browser then navigates there.
 */
export async function demoEnter(email: string): Promise<{ to?: string; error?: string }> {
  const kind = demoKind(email);
  if (!kind) return { error: "Not a demo address" };
  try {
    const db = getDb();
    if (kind === "coachee") return { to: `/me/${await demoCoacheeLink(db)}` };
    await ensureDemoCoach(db);
    await getAuth().api.signInEmail({ body: { email: DEMO_COACH_EMAIL, password: demoPassword() }, headers: await headers() });
    return { to: "/dashboard" };
  } catch {
    return { error: "The demo is not available right now. Please try again in a minute." };
  }
}
