import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach } from "./helpers";
import { coachees, coacheeAccess, sessions } from "@/lib/db/schema";
import { bookSession, nextSessionForCoachee, zonedToUtc } from "@/lib/schedule/service";
import { buildIcs } from "@/lib/schedule/ics";
import { sha256Hex } from "@/lib/security/crypto";

const future = (days = 3) => { const d = new Date(Date.now() + days * 86_400_000); return d.toISOString().slice(0, 11) + "09:30"; };

describe("time zones", () => {
  it("reads wall-clock time in the named zone", () => {
    expect(zonedToUtc("2026-12-14T09:30", "Asia/Dubai").toISOString()).toBe("2026-12-14T05:30:00.000Z");
    expect(zonedToUtc("2026-12-14T09:30", "UTC").toISOString()).toBe("2026-12-14T09:30:00.000Z");
    expect(zonedToUtc("2026-07-01T09:30", "Europe/London").toISOString()).toBe("2026-07-01T08:30:00.000Z");
    expect(() => zonedToUtc("tomorrow", "UTC")).toThrow();
  });
});
describe("calendar file", () => {
  it("builds a valid event with escaped text and CRLF lines", () => {
    const ics = buildIcs({ uid: "abc", start: new Date("2026-12-14T05:30:00Z"), minutes: 60, title: "Coaching; with, Debri", place: "Teams link" });
    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("DTSTART:20261214T053000Z");
    expect(ics).toContain("DTEND:20261214T063000Z");
    expect(ics).toContain("SUMMARY:Coaching\; with\\, Debri");
    expect(ics.split("\r\n").every((l) => l.length <= 75)).toBe(true);
  });
});
describe("booking", () => {
  async function setup() {
    const db = await createTestDb(); const coach = await makeCoach(db);
    const [c] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee A" }).returning();
    await db.insert(coacheeAccess).values({ coacheeId: c!.id, coachId: coach.id, tokenHash: sha256Hex("tok"), expiresAt: new Date(Date.now() + 86_400_000) } as never);
    return { db, coach, c: c! };
  }
  it("books the next numbered session and shows it to the coachee only", async () => {
    const { db, coach, c } = await setup();
    const r = await bookSession(db, coach.actor, c.id, { local: future(), timezone: "Asia/Dubai", minutes: 45, place: "Teams" });
    const [s] = await db.select().from(sessions);
    expect(s).toMatchObject({ number: 1, durationMinutes: 45, place: "Teams", timezone: "Asia/Dubai" });
    expect(r.sessionId).toBe(s!.id);
    const n = await nextSessionForCoachee(db, "tok");
    expect(n).toMatchObject({ number: 1, minutes: 45 });
    expect(await nextSessionForCoachee(db, "wrong")).toBeNull();
  });
  it("moves a planned session, and refuses a bad zone, length, past time or another coach", async () => {
    const { db, coach, c } = await setup(); const other = await makeCoach(db);
    const a = await bookSession(db, coach.actor, c.id, { local: future(3), timezone: "UTC", minutes: 60 });
    await bookSession(db, coach.actor, c.id, { local: future(5), timezone: "UTC", minutes: 60, sessionId: a.sessionId });
    expect((await db.select().from(sessions))).toHaveLength(1);
    await expect(bookSession(db, coach.actor, c.id, { local: future(), timezone: "Mars/Base", minutes: 60 })).rejects.toThrow(/time zone/);
    await expect(bookSession(db, coach.actor, c.id, { local: future(), timezone: "UTC", minutes: 5 })).rejects.toThrow(/15 and 240/);
    await expect(bookSession(db, coach.actor, c.id, { local: "2020-01-01T09:00", timezone: "UTC", minutes: 60 })).rejects.toThrow(/future/);
    await expect(bookSession(db, other.actor, c.id, { local: future(), timezone: "UTC", minutes: 60 })).rejects.toThrow();
  });
});
