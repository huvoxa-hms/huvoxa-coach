import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coachProfiles, coachees, sessions, supervisorShares } from "@/lib/db/schema";
import { audit } from "./audit";

export class AccessDenied extends Error {
  constructor(message = "Access denied") {
    super(message);
    this.name = "AccessDenied";
  }
}

export type Actor = { userId: string; role: "coach" | "supervisor" | "admin"; ip?: string | null };

export async function loadActor(db: Db, userId: string, ip?: string | null): Promise<Actor> {
  const [p] = await db.select().from(coachProfiles).where(eq(coachProfiles.userId, userId)).limit(1);
  if (!p) throw new AccessDenied("No coach profile");
  return { userId, role: p.role, ip };
}

/**
 * "Each coach sees only their own coachees." (spec s9)
 * Returns the coachee row, or throws AccessDenied. Administrators do NOT get coachee access here:
 * they manage coaches, licences and usage, never coachee data (spec s2).
 */
export async function requireOwnCoachee(db: Db, actor: Actor, coacheeId: string) {
  if (actor.role !== "coach") throw new AccessDenied("Only coaches can open coachee records");
  const [c] = await db
    .select()
    .from(coachees)
    .where(and(eq(coachees.id, coacheeId), eq(coachees.coachId, actor.userId), isNull(coachees.deletedAt)))
    .limit(1);
  if (!c) throw new AccessDenied("Coachee not found");
  await audit(db, { actorId: actor.userId, action: "coachee.read", entity: "coachee", entityId: c.id, coacheeId: c.id, ip: actor.ip });
  return c;
}

export async function requireOwnSession(db: Db, actor: Actor, sessionId: string) {
  if (actor.role !== "coach") throw new AccessDenied("Only coaches can open sessions");
  const [s] = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.id, sessionId), eq(sessions.coachId, actor.userId)))
    .limit(1);
  if (!s) throw new AccessDenied("Session not found");
  return s;
}

/** A supervisor sees only the items a coach has shared, and only until the share is revoked (spec s19). */
export async function requireShare(db: Db, actor: Actor, shareId: string) {
  if (actor.role !== "supervisor") throw new AccessDenied("Only supervisors can open shares");
  const [s] = await db
    .select()
    .from(supervisorShares)
    .where(and(eq(supervisorShares.id, shareId), eq(supervisorShares.supervisorId, actor.userId), isNull(supervisorShares.revokedAt)))
    .limit(1);
  if (!s) throw new AccessDenied("Share not found");
  await audit(db, { actorId: actor.userId, action: "share.read", entity: "supervisor_share", entityId: s.id, coacheeId: s.coacheeId, ip: actor.ip });
  return s;
}
