import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coacheeAccess, coachees, consentInvites, consents, sessions, user } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import { sha256Hex } from "@/lib/security/crypto";
import type { Actor } from "@/lib/security/access";
import { requireOwnCoachee, requireOwnSession } from "@/lib/security/access";
import { revokeSharesForCoachee } from "./supervision";
import { CONSENT_FORM_VERSION, CONSENT_TEXT } from "@/lib/pipeline/consent";

/**
 * Coachee consent portal (spec s18). The coach sends a one-time link. The coachee opens it on any device, with no
 * account, and can give, review or withdraw consent, say no to supervision sharing, or ask for deletion.
 * The link carries no identity: the page shows the coach's name and the consent text only.
 */
const DAYS = 14;

export async function createConsentInvite(db: Db, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const token = randomBytes(24).toString("base64url");
  await db.insert(consentInvites).values({ coacheeId: c.id, coachId: actor.userId, tokenHash: sha256Hex(token), expiresAt: new Date(Date.now() + DAYS * 86_400_000) });
  await audit(db, { actorId: actor.userId, action: "consent_invite.created", entity: "coachee", entityId: c.id, coacheeId: c.id, ip: actor.ip });
  return { token, expiresInDays: DAYS };
}

export async function openInvite(db: Db, token: string) {
  const [inv] = await db.select().from(consentInvites).where(and(eq(consentInvites.tokenHash, sha256Hex(token)), gt(consentInvites.expiresAt, new Date()))).limit(1);
  if (!inv) return null;
  const [c] = await db.select().from(coachees).where(and(eq(coachees.id, inv.coacheeId), isNull(coachees.deletedAt))).limit(1);
  const [coach] = await db.select({ name: user.name }).from(user).where(eq(user.id, inv.coachId)).limit(1);
  if (!c || !coach) return null;
  return { invite: inv, coachee: c, coachName: coach.name };
}

export type PortalState = { recording: boolean; aiUse: boolean; supervisorShare: boolean; deletionRequested: boolean; text: string };

export async function portalState(db: Db, token: string): Promise<(PortalState & { coachName: string }) | null> {
  const o = await openInvite(db, token);
  if (!o) return null;
  const active = await db.select().from(consents).where(and(eq(consents.coacheeId, o.coachee.id), eq(consents.method, "portal"), isNull(consents.withdrawnAt)));
  return {
    coachName: o.coachName,
    recording: active.some((x) => x.kind === "recording"),
    aiUse: active.some((x) => x.kind === "ai_use"),
    supervisorShare: !o.coachee.supervisorShareDeclinedAt,
    deletionRequested: !!o.coachee.deletionRequestedAt,
    text: CONSENT_TEXT,
  };
}

/** Records the coachee's choices. Recording and AI use are given together, because the form describes them together. */
export async function submitPortalConsent(db: Db, token: string, choice: { agree: boolean; allowSupervisorShare: boolean }, ip?: string | null) {
  const o = await openInvite(db, token);
  if (!o) throw new Error("This link has expired. Ask your coach for a new one.");
  const { coachee } = o;
  if (!choice.agree) throw new Error("Tick the box to agree, or leave this page without agreeing");
  const already = await db.select().from(consents).where(and(eq(consents.coacheeId, coachee.id), eq(consents.method, "portal"), isNull(consents.withdrawnAt)));
  for (const kind of ["recording", "ai_use"] as const) {
    if (already.some((x) => x.kind === kind)) continue;
    await db.insert(consents).values({ coacheeId: coachee.id, coachId: o.invite.coachId, kind, formVersion: CONSENT_FORM_VERSION, method: "portal", textHash: sha256Hex(CONSENT_TEXT) });
  }
  await db.update(coachees).set({ supervisorShareDeclinedAt: choice.allowSupervisorShare ? null : new Date() }).where(eq(coachees.id, coachee.id));
  if (!choice.allowSupervisorShare) await revokeSharesForCoachee(db, coachee.id);
  await audit(db, { actorId: `coachee:${coachee.id}`, action: "consent.granted_portal", entity: "coachee", entityId: coachee.id, coacheeId: coachee.id, ip, meta: { supervisorShare: choice.allowSupervisorShare } });
}

/** Withdrawal takes effect at once: any session already waiting on this consent can no longer record. */
export async function withdrawPortalConsent(db: Db, token: string, opts: { requestDeletion: boolean }, ip?: string | null) {
  const o = await openInvite(db, token);
  if (!o) throw new Error("This link has expired. Ask your coach for a new one.");
  await db.update(consents).set({ withdrawnAt: new Date() }).where(and(eq(consents.coacheeId, o.coachee.id), isNull(consents.withdrawnAt)));
  await revokeSharesForCoachee(db, o.coachee.id);
  if (opts.requestDeletion) await db.update(coachees).set({ deletionRequestedAt: new Date() }).where(eq(coachees.id, o.coachee.id));
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: opts.requestDeletion ? "consent.withdrawn_with_deletion_request" : "consent.withdrawn_portal", entity: "coachee", entityId: o.coachee.id, coacheeId: o.coachee.id, ip });
}

/** The coach starts a session on the coachee's stored portal consent instead of reading the form out in the room. */
export async function usePortalConsent(db: Db, actor: Actor, sessionId: string) {
  const s = await requireOwnSession(db, actor, sessionId);
  if (!["planned", "briefed"].includes(s.status)) throw new Error(`Consent cannot be recorded while the session is "${s.status}"`);
  const [c] = await db.select().from(consents).where(and(eq(consents.coacheeId, s.coacheeId), eq(consents.kind, "recording"), eq(consents.method, "portal"), isNull(consents.withdrawnAt))).limit(1);
  if (!c) throw new Error("The coachee has not given consent through their link yet");
  await db.update(sessions).set({ consentId: c.id, status: "consented" }).where(eq(sessions.id, s.id));
  await audit(db, { actorId: actor.userId, action: "consent.portal_used", entity: "consent", entityId: c.id, coacheeId: s.coacheeId, ip: actor.ip });
  return c;
}

/* ---------- Pairing by QR (in person) ---------- */

/** First open of the link. Lets the coach's screen show "scanned" before the coachee has decided. */
export async function markInviteOpened(db: Db, token: string) {
  await db.update(consentInvites).set({ openedAt: new Date() }).where(and(eq(consentInvites.tokenHash, sha256Hex(token)), isNull(consentInvites.openedAt)));
}

export type PairingStatus = "waiting" | "scanned" | "consented";

/** What the coach's pairing screen polls. Only the coach who made the invite can read it. */
export async function pairingStatus(db: Db, actor: Actor, inviteId: string): Promise<PairingStatus> {
  const [inv] = await db.select().from(consentInvites).where(and(eq(consentInvites.id, inviteId), eq(consentInvites.coachId, actor.userId))).limit(1);
  if (!inv) throw new Error("Pairing not found");
  const given = await db.select({ id: consents.id }).from(consents).where(and(eq(consents.coacheeId, inv.coacheeId), eq(consents.kind, "recording"), eq(consents.method, "portal"), isNull(consents.withdrawnAt))).limit(1);
  if (given[0]) return "consented";
  return inv.openedAt ? "scanned" : "waiting";
}

export async function createPairing(db: Db, actor: Actor, coacheeId: string) {
  const { token } = await createConsentInvite(db, actor, coacheeId);
  const [inv] = await db.select({ id: consentInvites.id }).from(consentInvites).where(eq(consentInvites.tokenHash, sha256Hex(token))).limit(1);
  return { token, inviteId: inv!.id };
}

/**
 * After the coachee has consented through the QR, the same page offers their coaching app. The consent link proves
 * the person is the one the coach paired with, so no account is needed. Never works before consent has been given.
 */
export async function mintAppAccessFromInvite(db: Db, token: string) {
  const o = await openInvite(db, token);
  if (!o) throw new Error("This link has expired. Ask your coach for a new one.");
  const given = await db.select({ id: consents.id }).from(consents).where(and(eq(consents.coacheeId, o.coachee.id), eq(consents.kind, "recording"), eq(consents.method, "portal"), isNull(consents.withdrawnAt))).limit(1);
  if (!given[0]) throw new Error("Give your consent first, then your app opens.");
  const app = randomBytes(24).toString("base64url");
  await db.insert(coacheeAccess).values({ coacheeId: o.coachee.id, coachId: o.invite.coachId, tokenHash: sha256Hex(app), expiresAt: new Date(Date.now() + 90 * 86_400_000) });
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: "coachee_access.created_from_pairing", entity: "coachee", entityId: o.coachee.id, coacheeId: o.coachee.id });
  return app;
}
