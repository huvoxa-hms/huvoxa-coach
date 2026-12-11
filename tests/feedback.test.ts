import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { createCoacheeAccess } from "@/lib/phase2/coachee-app";
import { feedbackForCoach, submitFeedback, lastSessionFor } from "@/lib/feedback/service";
import { sessions, sessionFeedback } from "@/lib/db/schema";

const cipher = testCipher();
const input = { ratings: { overall: 5, listening: 4, challenge: 3, usefulness: 4 }, helped: ["Felt listened to"], tryMore: ["More challenge"] };

async function coachee(db: Awaited<ReturnType<typeof createTestDb>>, coach: Awaited<ReturnType<typeof makeCoach>>, label: string) {
  const id = await makeCoachee(db, cipher, coach.id, label);
  await db.insert(sessions).values({ coachId: coach.id, coacheeId: id, number: 1, status: "notes_only" });
  return (await createCoacheeAccess(db, coach.actor, id)).token;
}

describe("anonymous session feedback", () => {
  it("stays hidden until three have responded, then is released together", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db);
    const t = [await coachee(db, coach, "A"), await coachee(db, coach, "B"), await coachee(db, coach, "C")];
    await submitFeedback(db, t[0]!, input); await submitFeedback(db, t[1]!, input);
    let f = await feedbackForCoach(db, coach.actor.userId);
    expect(f.batches).toHaveLength(0); expect(f.waiting).toBe(2);
    await submitFeedback(db, t[2]!, input);
    f = await feedbackForCoach(db, coach.actor.userId);
    expect(f.batches).toHaveLength(1); expect(f.batches[0]!.n).toBe(3); expect(f.waiting).toBe(0);
  });
  it("allows one rating per session and stores no person or session link", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db);
    const t = await coachee(db, coach, "A");
    expect((await lastSessionFor(db, t))!.rated).toBe(false);
    await submitFeedback(db, t, input);
    await expect(submitFeedback(db, t, input)).rejects.toThrow(/already/);
    const [row] = await db.select().from(sessionFeedback);
    expect(Object.keys(row!).sort()).toEqual(["batchId", "coachId", "helped", "id", "month", "ratings", "releasedAt", "tryMore"]);
  });
  it("rejects missing ratings", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db); const t = await coachee(db, coach, "A");
    await expect(submitFeedback(db, t, { ...input, ratings: { overall: 5 } })).rejects.toThrow(/rating/);
  });
});
