import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach, testCipher } from "./helpers";
import { briefings, coachees, debriefs, sessions, assessmentResults } from "@/lib/db/schema";
import { loadExampleCoachee } from "@/lib/demo/example";
import { deleteCoachee } from "@/lib/retention/coachee";
import { questionnaireResponses } from "@/lib/db/schema";
import { MemoryStorage } from "@/lib/pipeline/storage";

describe("example coachee", () => {
  it("fills every screen, once, and can be removed", async () => {
    const db = await createTestDb();
    const cipher = testCipher();
    const coach = await makeCoach(db);
    const id = await loadExampleCoachee(db, cipher, coach.actor);
    const ss = await db.select().from(sessions).where(eq(sessions.coacheeId, id));
    expect(ss.map((s) => s.status).sort()).toEqual(["analysed", "analysed", "analysed", "briefed"]);
    expect((await db.select().from(debriefs)).length).toBe(3);
    expect((await db.select().from(assessmentResults)).length).toBe(2);
    expect((await db.select().from(questionnaireResponses).where(eq(questionnaireResponses.coacheeId, id))).length).toBe(5);
    const next = ss.find((s) => s.status === "briefed")!;
    const [b] = await db.select().from(briefings).where(eq(briefings.sessionId, next.id));
    expect(b).toBeTruthy();
    await expect(loadExampleCoachee(db, cipher, coach.actor)).rejects.toThrow(/already loaded/);
    await deleteCoachee(db, new MemoryStorage(), coach.id, id);
    expect((await db.select().from(coachees).where(eq(coachees.id, id)))[0]?.deletedAt ?? null).not.toBeUndefined();
  });
});
