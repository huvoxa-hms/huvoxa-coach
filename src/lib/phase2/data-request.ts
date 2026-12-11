import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coacheeAccess, coachees, deletionReceipts } from "@/lib/db/schema";
import { sha256Hex } from "@/lib/security/crypto";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";
import { audit } from "@/lib/security/audit";
import { deleteCoachee } from "@/lib/retention/coachee";
import type { AudioStorage } from "@/lib/pipeline/storage";
import { openAccess } from "./coachee-app";

/**
 * A coachee's request to have everything held about them deleted.
 * requested -> in_progress (the coach has seen it) -> approved. Approving runs the full deletion; afterwards the old link
 * shows a receipt ("your data was deleted on ...") from deletion_receipts, which holds only a link hash and a date.
 */
export type DataRequestStatus = "requested" | "in_progress";

export function requestStatus(c: { dataRequestStatus: string | null; deletionRequestedAt: Date | null }): DataRequestStatus | null {
  if (c.dataRequestStatus === "in_progress") return "in_progress";
  if (c.dataRequestStatus === "requested" || c.deletionRequestedAt) return "requested";
  return null;
}

export async function requestDeletion(db: Db, token: string) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  if (requestStatus(o.coachee)) return { coachId: o.access.coachId, coacheeId: o.coachee.id, already: true };
  await db.update(coachees).set({ deletionRequestedAt: new Date(), dataRequestStatus: "requested" }).where(eq(coachees.id, o.coachee.id));
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: "data_request.requested", entity: "coachee", entityId: o.coachee.id, coacheeId: o.coachee.id });
  return { coachId: o.access.coachId, coacheeId: o.coachee.id, already: false };
}

export async function cancelRequest(db: Db, token: string) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  await db.update(coachees).set({ deletionRequestedAt: null, dataRequestStatus: null }).where(eq(coachees.id, o.coachee.id));
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: "data_request.cancelled", entity: "coachee", entityId: o.coachee.id, coacheeId: o.coachee.id });
}

export async function markInProgress(db: Db, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  if (!requestStatus(c)) throw new Error("There is no request from this coachee");
  await db.update(coachees).set({ dataRequestStatus: "in_progress", deletionRequestedAt: c.deletionRequestedAt ?? new Date() }).where(eq(coachees.id, c.id));
  await audit(db, { actorId: actor.userId, action: "data_request.in_progress", entity: "coachee", entityId: c.id, coacheeId: c.id });
}

/** Approves the request and deletes everything. The coachee's link keeps working only to show the receipt. */
export async function approveAndDelete(db: Db, storage: AudioStorage, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  if (!requestStatus(c)) throw new Error("There is no request from this coachee to approve");
  const links = await db.select({ h: coacheeAccess.tokenHash }).from(coacheeAccess).where(eq(coacheeAccess.coacheeId, c.id));
  for (const l of links) await db.insert(deletionReceipts).values({ tokenHash: l.h }).onConflictDoNothing();
  await deleteCoachee(db, storage, actor.userId, c.id);
}

/** For an old link whose coachee no longer exists: the date their deletion was approved, or null. */
export async function receiptFor(db: Db, token: string): Promise<Date | null> {
  const [r] = await db.select().from(deletionReceipts).where(eq(deletionReceipts.tokenHash, sha256Hex(token))).limit(1);
  return r?.approvedAt ?? null;
}
void and; void isNull;
