import { and, eq, gte, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { organisations, user } from "@/lib/db/schema";
import { orgsForEmail } from "./service";

/** The team pool that can pay this coach's next AI call, if any. The pool pays first, then the coach's own balance. */
export async function poolOrgFor(db: Db, coachId: string, cost: number): Promise<string | null> {
  const [u] = await db.select({ email: user.email }).from(user).where(eq(user.id, coachId)).limit(1);
  if (!u) return null;
  for (const o of await orgsForEmail(db, u.email)) {
    const [row] = await db.select({ p: organisations.creditsPool }).from(organisations).where(eq(organisations.id, o.id));
    if (row && row.p >= cost) return o.id;
  }
  return null;
}

/** Takes credits from a pool. False if it no longer holds enough (another coach used it first). */
export async function chargePool(db: Db, orgId: string, cost: number): Promise<boolean> {
  const r = await db.update(organisations).set({ creditsPool: sql`${organisations.creditsPool} - ${cost}` })
    .where(and(eq(organisations.id, orgId), gte(organisations.creditsPool, cost))).returning({ id: organisations.id });
  return r.length > 0;
}
