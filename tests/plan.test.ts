import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { coachees, goals } from "@/lib/db/schema";
import { MockProvider } from "@/lib/ai/provider";
import { acceptPlan, buildPlan, journeyFor, syncMilestones } from "@/lib/plan/service";
import { photoOf } from "@/lib/photo/service";

describe("plan, journey and photo", () => {
  it("refuses to draft with nothing to draft from, then drafts and applies on accept", async () => {
    const db = await createTestDb(); const cipher = testCipher();
    const coach = await makeCoach(db); const c = await makeCoachee(db, cipher, coach.id);
    const mock = new MockProvider(JSON.stringify({ goal: "Delegate so the team owns its work", behaviour: "Hands over tasks with clear outcomes", perception: "Team says they have room to decide", impact: "Fewer escalations", type: "leadership", model: "not-a-real-model", why: ["Delegation is the largest gap"], firstSession: ["What are you protecting by doing it yourself?"] }));
    const deps = { db, cipher, providerOverride: mock };
    await expect(buildPlan(deps, coach.actor, c)).rejects.toThrow(/nothing to build a plan/i);
    await db.insert(goals).values({ coacheeId: c, text: "Delegate more" });
    const draft = await buildPlan(deps, coach.actor, c);
    expect(draft.model).toBeNull(); // an id the app does not know is dropped
    expect(draft.type).toBe("leadership");
    await acceptPlan(db, coach.actor, c);
    const [row] = await db.select().from(coachees).where(eq(coachees.id, c));
    expect(row!.coachingType).toBe("leadership");
    expect(row!.planDraft).toBeNull();
    const [g] = await db.select().from(goals).where(eq(goals.coacheeId, c)).orderBy(goals.createdAt);
    expect(g).toBeTruthy();
  });
  it("works out where you are by itself", async () => {
    const db = await createTestDb(); const cipher = testCipher();
    const coach = await makeCoach(db); const c = await makeCoachee(db, cipher, coach.id);
    const j = await journeyFor(db, c);
    expect(j.steps.every((s) => !s.done)).toBe(true);
    await db.insert(goals).values({ coacheeId: c, text: "Delegate more" });
    await syncMilestones(db, c);
    expect((await journeyFor(db, c)).hasGoal).toBe(true);
  });
  it("encrypts a photo and returns null when there is none", async () => {
    const cipher = testCipher();
    expect(photoOf(cipher, { photoEnc: null })).toBeNull();
    const data = "data:image/jpeg;base64,AAAA";
    expect(photoOf(cipher, { photoEnc: cipher.encrypt(data) })).toBe(data);
  });
});
