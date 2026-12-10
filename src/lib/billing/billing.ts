import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coachProfiles, creditLedger, organisations, payments, user } from "@/lib/db/schema";
import { orgsForEmail } from "@/lib/team/service";
import { audit } from "@/lib/security/audit";
import type { Actor } from "@/lib/security/access";
import { currency, getPack } from "./packs";
import type { PayPalClient } from "./paypal";

/**
 * Buying credits (managed AI option). Price and credits come from our pack list. A payment adds credits exactly once,
 * whichever of the return page or the PayPal webhook arrives first, and only if PayPal reports the right amount.
 */
export async function startCheckout(db: Db, paypal: PayPalClient, actor: Actor, packId: string, baseUrl: string, orgId: string | null = null) {
  if (actor.role !== "coach") throw new Error("Only coaches can buy credits");
  const pack = getPack(packId);
  if (!pack) throw new Error("Unknown credit pack");
  if (orgId) {
    const [me] = await db.select({ email: user.email }).from(user).where(eq(user.id, actor.userId)).limit(1);
    if (!me || !(await orgsForEmail(db, me.email)).some((o) => o.id === orgId && o.isOwner)) throw new Error("Only the team owner can buy credits for the team");
  }
  const cur = currency();
  const ref = `${actor.userId.slice(0, 8)}-${Date.now()}`;
  const { orderId, approveUrl } = await paypal.createOrder({
    referenceId: ref, currency: cur, amountMinor: pack.amountMinor, description: `Huvoxa Coach: ${pack.label}`,
    returnUrl: `${baseUrl}/billing/return`, cancelUrl: `${baseUrl}/billing?cancelled=1`,
  });
  await db.insert(payments).values({ coachId: actor.userId, paypalOrderId: orderId, packId: pack.id, credits: pack.credits, orgId, amountMinor: pack.amountMinor, currency: cur });
  await audit(db, { actorId: actor.userId, action: "payment.started", entity: "payment", entityId: orderId, meta: { pack: pack.id } });
  return { approveUrl };
}

/** Marks the payment complete and adds credits, once. Safe to call twice. Returns the credits added (0 if already done). */
async function applyPayment(db: Db, orderId: string, captureId: string | null) {
  const done = await db.update(payments).set({ status: "completed", captureId, completedAt: new Date() })
    .where(and(eq(payments.paypalOrderId, orderId), eq(payments.status, "created"))).returning();
  const p = done[0];
  if (!p) return 0;
  if (p.orgId) {
    // Bought by a team owner for the shared pool.
    await db.update(organisations).set({ creditsPool: sql`${organisations.creditsPool} + ${p.credits}` }).where(eq(organisations.id, p.orgId));
    await db.insert(creditLedger).values({ coachId: p.coachId, delta: 0, reason: `Team pool purchase (${p.packId}, +${p.credits} credits to the team pool)`, byUser: "paypal" });
  } else {
    await db.update(coachProfiles).set({ creditsBalance: sql`${coachProfiles.creditsBalance} + ${p.credits}` }).where(eq(coachProfiles.userId, p.coachId));
    await db.insert(creditLedger).values({ coachId: p.coachId, delta: p.credits, reason: `PayPal purchase (${p.packId})`, byUser: "paypal" });
  }
  await audit(db, { actorId: p.coachId, action: "payment.completed", entity: "payment", entityId: orderId, meta: { credits: p.credits } });
  return p.credits;
}

/** The coach comes back from PayPal. We capture, then check the amount against what we asked for. */
export async function completeCheckout(db: Db, paypal: PayPalClient, actor: Actor, orderId: string) {
  const [p] = await db.select().from(payments).where(and(eq(payments.paypalOrderId, orderId), eq(payments.coachId, actor.userId))).limit(1);
  if (!p) throw new Error("Payment not found");
  if (p.status === "completed") return { credits: 0, alreadyDone: true };
  const cap = await paypal.captureOrder(orderId);
  if (cap.status !== "COMPLETED") {
    await db.update(payments).set({ status: "failed" }).where(and(eq(payments.id, p.id), eq(payments.status, "created")));
    throw new Error("The payment was not completed. You have not been charged for credits.");
  }
  if (cap.currency !== p.currency || cap.amountMinor !== p.amountMinor) {
    await db.update(payments).set({ status: "failed" }).where(eq(payments.id, p.id));
    await audit(db, { actorId: actor.userId, action: "payment.mismatch", entity: "payment", entityId: orderId });
    throw new Error("The amount paid did not match. No credits were added. Contact the administrator.");
  }
  return { credits: await applyPayment(db, orderId, cap.captureId), alreadyDone: false };
}

/** PayPal webhook (verified before this is called). Covers the case where the coach closes the tab after paying. */
export async function handlePayPalEvent(db: Db, event: { event_type?: string; resource?: { id?: string; status?: string; amount?: { currency_code: string; value: string }; supplementary_data?: { related_ids?: { order_id?: string } } } }) {
  if (event.event_type !== "PAYMENT.CAPTURE.COMPLETED") return { handled: false };
  const r = event.resource;
  const orderId = r?.supplementary_data?.related_ids?.order_id;
  if (!orderId || !r?.amount) return { handled: false };
  const [p] = await db.select().from(payments).where(eq(payments.paypalOrderId, orderId)).limit(1);
  if (!p) return { handled: false };
  if (r.amount.currency_code !== p.currency || Math.round(parseFloat(r.amount.value) * 100) !== p.amountMinor) return { handled: false };
  return { handled: true, credits: await applyPayment(db, orderId, r.id ?? null) };
}
