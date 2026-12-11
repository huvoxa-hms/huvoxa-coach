import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { createCoacheeAccess } from "@/lib/phase2/coachee-app";
import { saveLetter, lettersForCoachee, setBook, bookForCoachee } from "@/lib/phase2/letters";
import { milestonesFor } from "@/lib/phase2/milestones";
import { sessions } from "@/lib/db/schema";

const cipher = testCipher();
const letter = "Dear friend, I am so glad we are working together this year.";

describe("letters, book and milestones", () => {
  it("a letter stays hidden until released", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db); const id = await makeCoachee(db, cipher, coach.id);
    const { token } = await createCoacheeAccess(db, coach.actor, id);
    await saveLetter(db, cipher, coach.actor, id, "welcome", letter, false);
    expect((await lettersForCoachee(db, cipher, token)).welcome).toBeNull();
    await saveLetter(db, cipher, coach.actor, id, "welcome", letter, true);
    expect((await lettersForCoachee(db, cipher, token)).welcome).toBe(letter);
    await expect(saveLetter(db, cipher, (await makeCoach(db)).actor, id, "welcome", letter, true)).rejects.toThrow();
  });
  it("the newest book is the one coachees see", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db); const id = await makeCoachee(db, cipher, coach.id);
    const { token } = await createCoacheeAccess(db, coach.actor, id);
    expect(await bookForCoachee(db, token)).toBeNull();
    await setBook(db, coach.actor, { title: "Old", author: "A", isbn: "", why: "" });
    await new Promise((r) => setTimeout(r, 15));
    await setBook(db, coach.actor, { title: "Drive", author: "Daniel Pink", isbn: "978-1594484803", why: "Motivation" });
    const b = await bookForCoachee(db, token);
    expect(b!.title).toBe("Drive"); expect(b!.isbn).toBe("9781594484803");
  });
  it("milestones light up from real activity", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db); const id = await makeCoachee(db, cipher, coach.id);
    expect((await milestonesFor(db, id)).every((m) => !m.at)).toBe(true);
    await db.insert(sessions).values({ coachId: coach.id, coacheeId: id, number: 1, status: "notes_only" });
    expect((await milestonesFor(db, id)).find((m) => m.key === "s1")!.at).not.toBeNull();
  });
});
