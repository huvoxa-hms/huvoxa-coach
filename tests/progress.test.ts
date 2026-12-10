import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach, testCipher } from "./helpers";
import { commitments, coachees } from "@/lib/db/schema";
import { createCoacheeAccess } from "@/lib/phase2/coachee-app";
import { activitiesForCoach, activitiesForCoachee, assignActivity, completeActivity, listGoalRatings, needsAttention, rateGoalByLink } from "@/lib/progress/service";
import { loadExampleCoachee } from "@/lib/demo/example";

describe("progress", () => {
  it("goal ratings by link are limited to 0-10", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db);
    const [c] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee A" }).returning();
    const { token } = await createCoacheeAccess(db, coach.actor, c!.id);
    await rateGoalByLink(db, token, 7);
    await expect(rateGoalByLink(db, token, 11)).rejects.toThrow();
    await expect(rateGoalByLink(db, "bad", 5)).rejects.toThrow();
    expect((await listGoalRatings(db, c!.id)).map((r) => r.rating)).toEqual([7]);
  });
  it("activities: assign, coachee completes once, reflection encrypted and shown to coach", async () => {
    const db = await createTestDb(); const cipher = testCipher(); const coach = await makeCoach(db);
    const [c] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee A" }).returning();
    const { token } = await createCoacheeAccess(db, coach.actor, c!.id);
    await expect(assignActivity(db, coach.actor, c!.id, "nope", 7)).rejects.toThrow();
    await assignActivity(db, coach.actor, c!.id, "wins-journal", 7);
    const mine = await activitiesForCoachee(db, token);
    expect(mine.length).toBe(1);
    await completeActivity(db, cipher, token, mine[0]!.id, "I noticed I keep finishing what I start.");
    const list = await activitiesForCoach(db, cipher, coach.actor, c!.id);
    expect(list[0]!.status).toBe("done");
    expect(list[0]!.reflection).toMatch(/finishing/);
  });
  it("needs attention flags overdue experiments and stays quiet otherwise", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db);
    const [c] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee A" }).returning();
    expect(await needsAttention(db, coach.id)).toEqual([]);
    await db.insert(commitments).values({ coacheeId: c!.id, trigger: "t", action: "a", dueOn: new Date(Date.now() - 86_400_000) });
    const a = await needsAttention(db, coach.id);
    expect(a[0]!.items[0]).toMatch(/past due/);
  });
  it("example coachee carries the HDS 360 round so the report has data", async () => {
    const db = await createTestDb(); const cipher = testCipher(); const coach = await makeCoach(db);
    const id = await loadExampleCoachee(db, cipher, coach.actor);
    const { roundReport, listRounds } = await import("@/lib/hds360/service");
    const rounds = await listRounds(db, cipher, coach.actor, id);
    const rep = await roundReport(db, cipher, coach.actor, id, rounds[0]!.id);
    const by = Object.fromEntries(rep.result.derailers.map((d) => [d.scale, d.status]));
    expect(by.Leisurely).toBe("blind");
    expect(by.Cautious).toBe("acknowledged");
    expect(by.Diligent).toBe("acknowledged");
  });
});
