import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coachMessages, coachees, user } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import type { Cipher } from "@/lib/security/crypto";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";
import { openAccess } from "@/lib/phase2/coachee-app";

export type Message = { id: string; from: "coach" | "coachee"; text: string; at: Date; read: boolean };
const MAX = 2000;
const clean = (t: string) => {
  const x = t.trim();
  if (!x) throw new Error("Write a message first");
  if (x.length > MAX) throw new Error(`Keep it under ${MAX} characters`);
  return x;
};

export async function sendFromCoach(db: Db, cipher: Cipher, actor: Actor, coacheeId: string, text: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const [m] = await db.insert(coachMessages).values({ coacheeId: c.id, coachId: actor.userId, sender: "coach", bodyEnc: cipher.encrypt(clean(text)) }).returning();
  await audit(db, { actorId: actor.userId, action: "message.sent", entity: "coach_message", entityId: m!.id, coacheeId: c.id });
  return m!.id;
}

/** Returns true when the coach had no unread message from this coachee before this one, so the coach is emailed once, not per message. */
export async function sendFromCoachee(db: Db, cipher: Cipher, token: string, text: string) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  const body = clean(text);
  const [prior] = await db.select({ id: coachMessages.id }).from(coachMessages).where(and(eq(coachMessages.coacheeId, o.coachee.id), eq(coachMessages.sender, "coachee"), isNull(coachMessages.readAt))).limit(1);
  const [m] = await db.insert(coachMessages).values({ coacheeId: o.coachee.id, coachId: o.access.coachId, sender: "coachee", bodyEnc: cipher.encrypt(body) }).returning();
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: "message.sent", entity: "coach_message", entityId: m!.id, coacheeId: o.coachee.id });
  return { firstUnread: !prior, coachId: o.access.coachId, coacheeId: o.coachee.id };
}

const toMessage = (cipher: Cipher, r: typeof coachMessages.$inferSelect): Message => ({ id: r.id, from: r.sender as "coach" | "coachee", text: cipher.decrypt(r.bodyEnc), at: r.createdAt, read: !!r.readAt });

/** Opening the thread marks the other side's messages as read. */
export async function threadForCoach(db: Db, cipher: Cipher, actor: Actor, coacheeId: string): Promise<Message[]> {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const rows = await db.select().from(coachMessages).where(eq(coachMessages.coacheeId, c.id)).orderBy(asc(coachMessages.createdAt)).limit(200);
  await db.update(coachMessages).set({ readAt: new Date() }).where(and(eq(coachMessages.coacheeId, c.id), eq(coachMessages.sender, "coachee"), isNull(coachMessages.readAt)));
  return rows.map((r) => toMessage(cipher, r));
}

export async function threadForCoachee(db: Db, cipher: Cipher, token: string): Promise<Message[]> {
  const o = await openAccess(db, token);
  if (!o) return [];
  const rows = await db.select().from(coachMessages).where(eq(coachMessages.coacheeId, o.coachee.id)).orderBy(asc(coachMessages.createdAt)).limit(200);
  await db.update(coachMessages).set({ readAt: new Date() }).where(and(eq(coachMessages.coacheeId, o.coachee.id), eq(coachMessages.sender, "coach"), isNull(coachMessages.readAt)));
  return rows.map((r) => toMessage(cipher, r));
}

export async function unreadFromCoachees(db: Db, coachId: string): Promise<Record<string, number>> {
  const rows = await db.select({ id: coachMessages.coacheeId, n: sql<number>`count(*)::int` }).from(coachMessages)
    .where(and(eq(coachMessages.coachId, coachId), eq(coachMessages.sender, "coachee"), isNull(coachMessages.readAt))).groupBy(coachMessages.coacheeId);
  return Object.fromEntries(rows.map((r) => [r.id, r.n]));
}

export async function unreadForCoachee(db: Db, coacheeId: string): Promise<number> {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(coachMessages).where(and(eq(coachMessages.coacheeId, coacheeId), eq(coachMessages.sender, "coach"), isNull(coachMessages.readAt)));
  return r?.n ?? 0;
}

export async function coachEmail(db: Db, coachId: string): Promise<string | null> {
  const [u] = await db.select({ email: user.email }).from(user).where(eq(user.id, coachId)).limit(1);
  return u?.email ?? null;
}
void desc; void coachees;
