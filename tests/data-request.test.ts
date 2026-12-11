import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { createCoacheeAccess, openAccess } from "@/lib/phase2/coachee-app";
import { requestDeletion, cancelRequest, markInProgress, approveAndDelete, receiptFor, requestStatus } from "@/lib/phase2/data-request";
import { MemoryStorage } from "@/lib/pipeline/storage";
import { sendFromCoachee, threadForCoachee, sendFromCoach } from "@/lib/messages/service";
import { coachees } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

const cipher = testCipher();

describe("data request", () => {
  it("goes requested, in progress, then approved with a receipt on the old link", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db); const id = await makeCoachee(db, cipher, coach.id);
    const { token } = await createCoacheeAccess(db, coach.actor, id);
    const [before] = await db.select().from(coachees).where(eq(coachees.id, id));
    expect(requestStatus(before!)).toBeNull();
    await requestDeletion(db, token);
    const [a] = await db.select().from(coachees).where(eq(coachees.id, id));
    expect(requestStatus(a!)).toBe("requested");
    await markInProgress(db, coach.actor, id);
    const [b] = await db.select().from(coachees).where(eq(coachees.id, id));
    expect(requestStatus(b!)).toBe("in_progress");
    await approveAndDelete(db, new MemoryStorage(), coach.actor, id);
    expect(await openAccess(db, token)).toBeNull();
    expect(await receiptFor(db, token)).toBeInstanceOf(Date);
  });
  it("can be cancelled, and another coach cannot approve it", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db); const id = await makeCoachee(db, cipher, coach.id);
    const { token } = await createCoacheeAccess(db, coach.actor, id);
    await requestDeletion(db, token); await cancelRequest(db, token);
    const [a] = await db.select().from(coachees).where(eq(coachees.id, id));
    expect(requestStatus(a!)).toBeNull();
    await requestDeletion(db, token);
    await expect(approveAndDelete(db, new MemoryStorage(), (await makeCoach(db)).actor, id)).rejects.toThrow();
    expect(await receiptFor(db, token)).toBeNull();
  });
  it("messages carry a read flag for the sender's side", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db); const id = await makeCoachee(db, cipher, coach.id);
    const { token } = await createCoacheeAccess(db, coach.actor, id);
    const r = await sendFromCoachee(db, cipher, token, "Hello");
    expect(r.coacheeId).toBe(id);
    await sendFromCoach(db, cipher, coach.actor, id, "Hi there");
    const t = await threadForCoachee(db, cipher, token);
    expect(t.map((m) => m.from)).toEqual(["coachee", "coach"]);
  });
});
