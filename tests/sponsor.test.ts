import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach, testCipher } from "./helpers";
import { coachees, goals, coacheeAccess } from "@/lib/db/schema";
import { createSponsorLink, revokeSponsorLinks, sponsorSummary, respondToSponsorRequest, stopSponsorSharing, pendingSponsorRequest } from "@/lib/sponsor/service";
import { sha256Hex } from "@/lib/security/crypto";

async function setup() {
  const db = await createTestDb(); const coach = await makeCoach(db); const cipher = testCipher();
  const [c] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee A" }).returning();
  await db.insert(goals).values({ coacheeId: c!.id, coachId: coach.id, text: "Lead the team through the merger" } as never);
  const access = "coachee-token-1";
  await db.insert(coacheeAccess).values({ coacheeId: c!.id, coachId: coach.id, tokenHash: sha256Hex(access), expiresAt: new Date(Date.now() + 86_400_000) } as never);
  return { db, coach, cipher, c: c!, access };
}

describe("sponsor report with coachee approval", () => {
  it("shows the sponsor nothing until the coachee approves", async () => {
    const { db, coach, cipher, c } = await setup();
    const { token } = await createSponsorLink(db, cipher, coach.actor, c.id, { sections: ["goal", "sessions"] });
    const s = await sponsorSummary(db, cipher, token);
    expect(s).toMatchObject({ waiting: true });
    expect(s).not.toHaveProperty("goal");
  });
  it("shows only the sections the coachee ticked", async () => {
    const { db, coach, cipher, c, access } = await setup();
    const { token } = await createSponsorLink(db, cipher, coach.actor, c.id, { sections: ["goal", "sessions", "themes"], themes: "Delegation and trust" });
    const p = await pendingSponsorRequest(db, cipher, access);
    expect(p!.preview.themes).toBe("Delegation and trust");
    await respondToSponsorRequest(db, access, p!.request!.id, ["goal", "activities" /* not asked for */]);
    const s = await sponsorSummary(db, cipher, token) as Record<string, unknown>;
    expect(s.goal).toMatch(/merger/);
    expect(s).not.toHaveProperty("themes", "Delegation and trust");
    expect(s.themes).toBeUndefined();
    expect(s.sessionsHeld).toBeUndefined();
    expect(s.activities).toBeUndefined();
  });
  it("declining everything keeps the report empty, and withdrawing switches it off at once", async () => {
    const { db, coach, cipher, c, access } = await setup();
    const a = await createSponsorLink(db, cipher, coach.actor, c.id, { sections: ["goal"] });
    const p = await pendingSponsorRequest(db, cipher, access);
    await respondToSponsorRequest(db, access, p!.request!.id, []);
    expect(await sponsorSummary(db, cipher, a.token)).toMatchObject({ waiting: false, approved: [] });
    const b = await createSponsorLink(db, cipher, coach.actor, c.id, { sections: ["goal"] });
    const q = await pendingSponsorRequest(db, cipher, access);
    await respondToSponsorRequest(db, access, q!.request!.id, ["goal"]);
    expect((await sponsorSummary(db, cipher, b.token) as Record<string, unknown>).goal).toMatch(/merger/);
    await stopSponsorSharing(db, access);
    expect(await sponsorSummary(db, cipher, b.token)).toBeNull();
  });
  it("a wrong coachee link cannot answer, and the coach needs a section", async () => {
    const { db, coach, cipher, c } = await setup();
    await createSponsorLink(db, cipher, coach.actor, c.id, { sections: ["goal"] });
    await expect(respondToSponsorRequest(db, "nope", "x", ["goal"])).rejects.toThrow();
    await expect(createSponsorLink(db, cipher, coach.actor, c.id, { sections: [] })).rejects.toThrow(/at least one/);
    await expect(createSponsorLink(db, cipher, coach.actor, c.id, { sections: ["themes"] })).rejects.toThrow(/themes/);
  });
  it("stops working once the coach revokes, and another coach cannot create one", async () => {
    const { db, coach, cipher, c } = await setup(); const other = await makeCoach(db);
    const { token } = await createSponsorLink(db, cipher, coach.actor, c.id, { sections: ["goal"] });
    await revokeSponsorLinks(db, coach.actor, c.id);
    expect(await sponsorSummary(db, cipher, token)).toBeNull();
    await expect(createSponsorLink(db, cipher, other.actor, c.id, { sections: ["goal"] })).rejects.toThrow();
  });
});
