import type { Db } from "@/lib/db";
import { auditLog } from "@/lib/db/schema";

export type AuditEvent = {
  actorId: string | null;
  action: string; // e.g. "coachee.read", "consent.granted", "recording.deleted"
  entity: string;
  entityId?: string | null;
  coacheeId?: string | null;
  ip?: string | null;
  meta?: Record<string, unknown>;
};

/** Every read or change of coachee data goes through here. Rows can never be edited or removed. */
export async function audit(db: Db, e: AuditEvent): Promise<void> {
  await db.insert(auditLog).values({
    actorId: e.actorId,
    action: e.action,
    entity: e.entity,
    entityId: e.entityId ?? null,
    coacheeId: e.coacheeId ?? null,
    ip: e.ip ?? null,
    meta: e.meta ?? {},
  });
}
