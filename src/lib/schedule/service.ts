import { and, eq, gte, asc } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { sessions, coachees, user } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import { requireOwnCoachee, requireOwnSession, type Actor } from "@/lib/security/access";
import { openAccess } from "@/lib/phase2/coachee-app";

/** A short list is enough for a coach in the Gulf, Europe, Africa and beyond. Anything else is refused. */
export const ZONES = ["Asia/Dubai", "Africa/Johannesburg", "Europe/London", "Europe/Paris", "Asia/Riyadh", "Asia/Kolkata", "Asia/Singapore", "America/New_York", "America/Los_Angeles", "Australia/Sydney", "UTC"] as const;

/** "2026-12-14T09:30" read as the wall-clock time in a named zone, returned as the real moment in UTC. */
export function zonedToUtc(local: string, tz: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) throw new Error("Choose a valid date and time");
  const asUtc = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!);
  const offsetAt = (t: number) => {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(t));
    const g = (k: string) => +parts.find((p) => p.type === k)!.value;
    return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - t;
  };
  let t = asUtc - offsetAt(asUtc);
  t = asUtc - offsetAt(t); // second pass handles a clock change inside the window
  return new Date(t);
}

/**
 * Book a session. With sessionId it moves an existing planned session. Without, it makes the next numbered one.
 * The coachee's app shows it with an "Add to calendar" link. Nothing is sent from here.
 */
export async function bookSession(db: Db, actor: Actor, coacheeId: string, input: { local: string; timezone: string; minutes: number; place?: string; sessionId?: string }) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  if (!(ZONES as readonly string[]).includes(input.timezone)) throw new Error("Choose a time zone from the list");
  const minutes = Math.round(input.minutes);
  if (!(minutes >= 15 && minutes <= 240)) throw new Error("A session lasts between 15 and 240 minutes");
  const place = (input.place ?? "").trim().slice(0, 200) || null;
  if (place && /<|>/.test(place)) throw new Error("Use plain text for the place or meeting link");
  const startsAt = zonedToUtc(input.local, input.timezone);
  if (startsAt.getTime() < Date.now() - 3_600_000) throw new Error("Choose a time in the future");
  if (input.sessionId) {
    const s = await requireOwnSession(db, actor, input.sessionId);
    if (s.coacheeId !== c.id) throw new Error("That session belongs to someone else");
    if (!["planned", "briefed"].includes(s.status)) throw new Error("Only a session that has not happened yet can be moved");
    await db.update(sessions).set({ scheduledAt: startsAt, durationMinutes: minutes, place, timezone: input.timezone }).where(eq(sessions.id, s.id));
    await audit(db, { actorId: actor.userId, action: "session.rescheduled", entity: "session", entityId: s.id, coacheeId: c.id, ip: actor.ip });
    return { sessionId: s.id, startsAt };
  }
  const all = await db.select({ n: sessions.number }).from(sessions).where(eq(sessions.coacheeId, c.id));
  const [s] = await db.insert(sessions).values({ coachId: actor.userId, coacheeId: c.id, number: Math.max(0, ...all.map((x) => x.n)) + 1, scheduledAt: startsAt, durationMinutes: minutes, place, timezone: input.timezone }).returning();
  await audit(db, { actorId: actor.userId, action: "session.booked", entity: "session", entityId: s!.id, coacheeId: c.id, ip: actor.ip });
  return { sessionId: s!.id, startsAt };
}

/** The coachee's next booked session, found from their private link. Shows only time, length and place. */
export async function nextSessionForCoachee(db: Db, token: string) {
  const o = await openAccess(db, token);
  if (!o) return null;
  const [s] = await db.select().from(sessions).where(and(eq(sessions.coacheeId, o.coachee.id), gte(sessions.scheduledAt, new Date(Date.now() - 3_600_000)), eq(sessions.status, "planned"))).orderBy(asc(sessions.scheduledAt)).limit(1);
  if (!s?.scheduledAt) return null;
  const [coach] = await db.select({ name: user.name }).from(user).where(eq(user.id, s.coachId)).limit(1);
  return { id: s.id, number: s.number, startsAt: s.scheduledAt, minutes: s.durationMinutes, place: s.place, timezone: s.timezone, coachName: coach?.name ?? "your coach" };
}

export async function sessionForIcs(db: Db, actor: Actor, sessionId: string) {
  const s = await requireOwnSession(db, actor, sessionId);
  if (!s.scheduledAt) return null;
  const [c] = await db.select({ label: coachees.label }).from(coachees).where(eq(coachees.id, s.coacheeId)).limit(1);
  return { session: s, label: c?.label ?? "Coachee" };
}
