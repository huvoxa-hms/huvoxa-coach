import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { createCoacheeAccess } from "@/lib/phase2/coachee-app";
import { writeUpComments, feedbackForCoach, submitFeedback, lastSessionFor } from "@/lib/feedback/service";
import { MockProvider } from "@/lib/ai/provider";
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
    await submitFeedback(db, cipher, t[0]!, input); await submitFeedback(db, cipher, t[1]!, input);
    let f = await feedbackForCoach(db, cipher, coach.actor.userId);
    expect(f.batches).toHaveLength(0); expect(f.waiting).toBe(2);
    await submitFeedback(db, cipher, t[2]!, input);
    f = await feedbackForCoach(db, cipher, coach.actor.userId);
    expect(f.batches).toHaveLength(1); expect(f.batches[0]!.n).toBe(3); expect(f.waiting).toBe(0);
  });
  it("allows one rating per session and stores no person or session link", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db);
    const t = await coachee(db, coach, "A");
    expect((await lastSessionFor(db, t))!.rated).toBe(false);
    await submitFeedback(db, cipher, t, input);
    await expect(submitFeedback(db, cipher, t, input)).rejects.toThrow(/already/);
    const [row] = await db.select().from(sessionFeedback);
    expect(Object.keys(row!).sort()).toEqual(["batchId", "coachId", "commentEnc", "helped", "id", "month", "ratings", "releasedAt", "tryMore"]);
  });
  it("rejects missing ratings", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db); const t = await coachee(db, coach, "A");
    await expect(submitFeedback(db, cipher, t, { ...input, ratings: { overall: 5 } })).rejects.toThrow(/rating/);
  });
  it("rewrites comments with the AI and erases the originals", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db, { credits: 20 });
    const t = [await coachee(db, coach, "A"), await coachee(db, coach, "B"), await coachee(db, coach, "C")];
    for (const x of t) await submitFeedback(db, cipher, x, { ...input, comment: "Call me at +971 50 123 4567. I want more challenge." });
    const provider = new MockProvider(JSON.stringify({ text: "You listen well and could push harder. Try naming one challenge per session so coachees can stretch further." }));
    expect(await writeUpComments({ db, cipher, providerOverride: provider }, coach.actor)).toBe(1);
    const f = await feedbackForCoach(db, cipher, coach.actor.userId);
    expect(f.batches[0]!.writeup).toMatch(/listen well/);
    const rows = await db.select().from(sessionFeedback);
    expect(rows.every((r) => r.commentEnc === null)).toBe(true);
  });
});
