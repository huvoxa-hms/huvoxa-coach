import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach, testCipher } from "./helpers";
import { coachees, questionnaireResponses } from "@/lib/db/schema";
import { createCoacheeAccess } from "@/lib/phase2/coachee-app";
import { assignQuestionnaire, listForCoach, pendingForCoachee, submitQuestionnaire } from "@/lib/questionnaires/service";
import { WORKING_STYLE } from "@/lib/questionnaires/defs";

describe("questionnaire flow", () => {
  it("coach assigns, coachee answers by link, coach sees scores, answers stay encrypted", async () => {
    const db = await createTestDb();
    const cipher = testCipher();
    const coach = await makeCoach(db);
    const [c] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee A" }).returning();
    const { token } = await createCoacheeAccess(db, coach.actor, c!.id);
    const rid = await assignQuestionnaire(db, coach.actor, c!.id, "working-style");
    expect(await assignQuestionnaire(db, coach.actor, c!.id, "working-style")).toBe(rid); // no duplicate open request
    expect((await pendingForCoachee(db, token)).length).toBe(1);
    const likert = Object.fromEntries(WORKING_STYLE.items.map((i) => [i.id, 3]));
    await submitQuestionnaire(db, cipher, token, rid, { likert, wheel: {}, text: {} });
    expect((await pendingForCoachee(db, token)).length).toBe(0);
    await expect(submitQuestionnaire(db, cipher, token, rid, { likert, wheel: {}, text: {} })).rejects.toThrow();
    const r = await listForCoach(db, cipher, coach.actor, c!.id);
    expect(r.done.length).toBe(1);
    expect(r.done[0]!.scores.scales.every((s) => s.band === "middle")).toBe(true);
    const [row] = await db.select().from(questionnaireResponses).where(eq(questionnaireResponses.id, rid));
    expect(row!.answersEnc).not.toContain("\"likert\"");
  });
  it("another link cannot answer someone else's request", async () => {
    const db = await createTestDb();
    const coach = await makeCoach(db);
    const [a] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee A" }).returning();
    const [b] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee B" }).returning();
    const rid = await assignQuestionnaire(db, coach.actor, a!.id, "energy-check");
    const { token: tb } = await createCoacheeAccess(db, coach.actor, b!.id);
    const likert = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [["e1","e2","e3","t1","t2","t3"][i]!, 3]));
    await expect(submitQuestionnaire(db, testCipher(), tb, rid, { likert, wheel: {}, text: {} })).rejects.toThrow();
  });
});
