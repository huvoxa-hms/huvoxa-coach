import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach } from "./helpers";
import { coachees, goals } from "@/lib/db/schema";
import { createSponsorLink, revokeSponsorLinks, sponsorSummary } from "@/lib/sponsor/service";

describe("sponsor view", () => {
  it("needs the coach to confirm the coachee agreed", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db);
    const [c] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee A" }).returning();
    await expect(createSponsorLink(db, coach.actor, c!.id, false)).rejects.toThrow(/agreed/);
  });
  it("shows only the goal and counts, and stops working once revoked", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db);
    const [c] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee A" }).returning();
    await db.insert(goals).values({ coacheeId: c!.id, coachId: coach.id, text: "Lead the team through the merger" } as never);
    const { token } = await createSponsorLink(db, coach.actor, c!.id, true);
    const s = await sponsorSummary(db, token);
    expect(s!.goal).toMatch(/merger/);
    expect(Object.keys(s!).sort()).toEqual(["activities", "confidence", "experiments", "expiresAt", "goal", "sessionsHeld"]);
    expect(await sponsorSummary(db, "wrong")).toBeNull();
    await revokeSponsorLinks(db, coach.actor, c!.id);
    expect(await sponsorSummary(db, token)).toBeNull();
  });
  it("another coach cannot create a link for this coachee", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db); const other = await makeCoach(db);
    const [c] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee A" }).returning();
    await expect(createSponsorLink(db, other.actor, c!.id, true)).rejects.toThrow();
  });
});
