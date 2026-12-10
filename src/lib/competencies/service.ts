import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { competencyFrameworks, competencyRatings, sessions, user } from "@/lib/db/schema";
import { orgIdsForEmail, orgsForEmail } from "@/lib/team/service";
import { audit } from "@/lib/security/audit";
import { BUILT_IN, hints, parseCustom, type Framework } from "./frameworks";

export async function listFrameworks(db: Db, coachId: string): Promise<Framework[]> {
  const custom = await db.select().from(competencyFrameworks).where(eq(competencyFrameworks.coachId, coachId)).orderBy(asc(competencyFrameworks.createdAt));
  // Sets the team owner has shared with every member of the coach's team(s).
  const [u] = await db.select({ email: user.email }).from(user).where(eq(user.id, coachId)).limit(1);
  const orgIds = u ? await orgIdsForEmail(db, u.email) : [];
  const shared = orgIds.length ? await db.select().from(competencyFrameworks).where(and(inArray(competencyFrameworks.orgId, orgIds), ne(competencyFrameworks.coachId, coachId))).orderBy(asc(competencyFrameworks.createdAt)) : [];
  return [...BUILT_IN, ...custom.map((c) => ({ id: c.id, name: c.orgId ? `${c.name} (team)` : c.name, builtIn: false, competencies: c.competencies })), ...shared.map((c) => ({ id: c.id, name: `${c.name} (team)`, builtIn: false, competencies: c.competencies }))];
}

export async function createFramework(db: Db, coachId: string, name: string, text: string, orgId: string | null = null) {
  const n = name.trim().slice(0, 80);
  if (!n) throw new Error("Give the set a name");
  const competencies = parseCustom(text);
  if (orgId) {
    const [me] = await db.select({ email: user.email }).from(user).where(eq(user.id, coachId)).limit(1);
    if (!me || !(await orgsForEmail(db, me.email)).some((o) => o.id === orgId && o.isOwner)) throw new Error("Only the team owner can share a set with the team");
  }
  const [row] = await db.insert(competencyFrameworks).values({ coachId, name: n, competencies, orgId }).returning();
  await audit(db, { actorId: coachId, action: "competency_framework.created", entity: "competency_framework", entityId: row!.id });
  return row!;
}

/** Saves ratings (1-5) for one session. Re-saving replaces earlier ratings for that session and set. */
export async function saveRatings(db: Db, coachId: string, sessionId: string, frameworkId: string, ratings: Record<string, number>) {
  const [s] = await db.select({ id: sessions.id }).from(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.coachId, coachId))).limit(1);
  if (!s) throw new Error("Session not found");
  const fw = (await listFrameworks(db, coachId)).find((f) => f.id === frameworkId);
  if (!fw) throw new Error("Unknown competency set");
  const rows = fw.competencies.filter((c) => ratings[c.key] !== undefined).map((c) => {
    const v = ratings[c.key]!;
    if (!Number.isInteger(v) || v < 1 || v > 5) throw new Error("Ratings are whole numbers from 1 to 5");
    return { coachId, sessionId, frameworkId, competencyKey: c.key, rating: v };
  });
  if (!rows.length) throw new Error("Rate at least one competency");
  await db.insert(competencyRatings).values(rows).onConflictDoUpdate({ target: [competencyRatings.sessionId, competencyRatings.frameworkId, competencyRatings.competencyKey], set: { rating: sql`excluded.rating` } });
  await audit(db, { actorId: coachId, action: "competency.rated", entity: "session", entityId: sessionId });
}

export type Trend = { key: string; name: string; hint: string; latest: number; average: number; count: number; series: number[] };

export async function trend(db: Db, coachId: string, frameworkId: string) {
  const fw = (await listFrameworks(db, coachId)).find((f) => f.id === frameworkId);
  if (!fw) return null;
  const rows = await db.select({ r: competencyRatings, n: sessions.number, at: sessions.createdAt }).from(competencyRatings).innerJoin(sessions, eq(sessions.id, competencyRatings.sessionId))
    .where(and(eq(competencyRatings.coachId, coachId), eq(competencyRatings.frameworkId, frameworkId))).orderBy(asc(competencyRatings.createdAt));
  const items: Trend[] = fw.competencies.map((c) => {
    const series = rows.filter((x) => x.r.competencyKey === c.key).map((x) => x.r.rating);
    const avg = series.length ? series.reduce((a, b) => a + b, 0) / series.length : 0;
    return { key: c.key, name: c.name, hint: c.hint, latest: series.at(-1) ?? 0, average: avg, count: series.length, series };
  });
  return { framework: fw, items, hints: hints(items) };
}
