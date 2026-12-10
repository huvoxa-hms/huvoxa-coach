import { and, eq, gte, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coachProfiles, creditLedger } from "@/lib/db/schema";
import { chargePool, poolOrgFor } from "@/lib/team/pool";

/** Practice calls run on the platform's OpenAI key, so they always use credits, whatever AI mode the coach is in. The team pool pays first. */
export async function canAfford(db: Db, coachId: string, cost: number): Promise<boolean> {
  if (await poolOrgFor(db, coachId, cost)) return true;
  const [p] = await db.select({ b: coachProfiles.creditsBalance }).from(coachProfiles).where(eq(coachProfiles.userId, coachId)).limit(1);
  return !!p && p.b >= cost;
}

export async function chargePractice(db: Db, coachId: string, cost: number, rehearsalId: string): Promise<boolean> {
  const org = await poolOrgFor(db, coachId, cost);
  if (org && (await chargePool(db, org, cost))) {
    await db.insert(creditLedger).values({ coachId, delta: 0, reason: `Practice conversation ${rehearsalId}: ${cost} credits from the team pool`, byUser: "system" });
    return true;
  }
  const r = await db.update(coachProfiles).set({ creditsBalance: sql`${coachProfiles.creditsBalance} - ${cost}` })
    .where(and(eq(coachProfiles.userId, coachId), gte(coachProfiles.creditsBalance, cost))).returning({ id: coachProfiles.userId });
  if (r.length === 0) return false;
  await db.insert(creditLedger).values({ coachId, delta: -cost, reason: `Practice conversation ${rehearsalId}`, byUser: "system" });
  return true;
}
