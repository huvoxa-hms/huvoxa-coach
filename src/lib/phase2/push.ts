import { and, eq } from "drizzle-orm";
import * as webpush from "web-push";
import type { Db } from "@/lib/db";
import { coachPushSubscriptions, pushSubscriptions } from "@/lib/db/schema";
import { computeNudges, openAccess } from "./coachee-app";

/**
 * Reminders by browser push (spec s18). The message is always the same generic line, so nothing about the coaching
 * appears on a lock screen. One reminder at most per day, and only when the in-app prompt rules say there is something to do.
 * On iPhone, web push works for a page added to the home screen.
 */
export type PushSub = { endpoint: string; keys: { p256dh: string; auth: string } };
export interface PushSender { send(sub: PushSub, payload: string): Promise<void> }

export class WebPushSender implements PushSender {
  constructor() {
    const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
    if (!pub || !priv) throw new Error("Push is not configured (VAPID keys)");
    webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:hello@huvoxa.io", pub, priv);
  }
  async send(sub: PushSub, payload: string) { await webpush.sendNotification(sub, payload, { TTL: 60 * 60 * 12 }); }
}

export async function savePushSubscription(db: Db, token: string, sub: PushSub) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more");
  if (!sub?.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys?.auth) throw new Error("Invalid subscription");
  await db.insert(pushSubscriptions).values({ coacheeId: o.coachee.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { coacheeId: o.coachee.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
}

export async function removePushSubscription(db: Db, token: string, endpoint: string) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more");
  await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.coacheeId, o.coachee.id)));
}

const MIN_GAP_MS = 20 * 3_600_000;

export async function sendDueReminders(db: Db, sender: PushSender, now = new Date()) {
  const subs = await db.select().from(pushSubscriptions);
  let sent = 0, removed = 0, skipped = 0;
  for (const s of subs) {
    if (s.lastSentAt && now.getTime() - s.lastSentAt.getTime() < MIN_GAP_MS) { skipped++; continue; }
    if ((await computeNudges(db, s.coacheeId)).length === 0) { skipped++; continue; }
    try {
      await sender.send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: "Your coaching", body: "You have something waiting." }));
      await db.update(pushSubscriptions).set({ lastSentAt: now }).where(eq(pushSubscriptions.id, s.id));
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) { await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id)); removed++; } else skipped++;
    }
  }
  return { sent, removed, skipped };
}

/** Immediate generic push to one coachee's devices, for a new message. */
export async function pushToCoachee(db: Db, sender: PushSender, coacheeId: string, payload: { title: string; body: string; url?: string; tag?: string }) {
  const subs = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.coacheeId, coacheeId));
  for (const s of subs) {
    try { await sender.send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload)); }
    catch (e) { const code = (e as { statusCode?: number }).statusCode; if (code === 404 || code === 410) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id)); }
  }
}

/* ---------- Coach devices ---------- */

export async function saveCoachPush(db: Db, userId: string, sub: PushSub) {
  if (!sub?.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys?.auth) throw new Error("Invalid subscription");
  await db.insert(coachPushSubscriptions).values({ userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth })
    .onConflictDoUpdate({ target: coachPushSubscriptions.endpoint, set: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
}
export async function removeCoachPush(db: Db, userId: string, endpoint: string) {
  await db.delete(coachPushSubscriptions).where(and(eq(coachPushSubscriptions.endpoint, endpoint), eq(coachPushSubscriptions.userId, userId)));
}

/** Immediate generic push to the coach's devices, for a new message or a request from a coachee. Never says who or what. */
export async function pushToCoach(db: Db, sender: PushSender, userId: string, payload: { title: string; body: string; url?: string; tag?: string }) {
  const subs = await db.select().from(coachPushSubscriptions).where(eq(coachPushSubscriptions.userId, userId));
  for (const s of subs) {
    try { await sender.send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload)); }
    catch (e) { const code = (e as { statusCode?: number }).statusCode; if (code === 404 || code === 410) await db.delete(coachPushSubscriptions).where(eq(coachPushSubscriptions.id, s.id)); }
  }
}
