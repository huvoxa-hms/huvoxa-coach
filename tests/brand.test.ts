import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach } from "./helpers";
import { brandOf, saveBrand } from "@/lib/brand/service";

describe("coachee app branding", () => {
  it("saves a name, a listed colour and a welcome line, and returns them", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db);
    await saveBrand(db, coach.actor, { name: " Van Wyk Coaching ", colour: "#7048e8", welcome: "Welcome. Small steps count." });
    expect(await brandOf(db, coach.id)).toEqual({ name: "Van Wyk Coaching", colour: "#7048e8", welcome: "Welcome. Small steps count." });
  });
  it("refuses unlisted colours, links and markup", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db);
    await expect(saveBrand(db, coach.actor, { colour: "#ffffff" })).rejects.toThrow(/listed colours/);
    await expect(saveBrand(db, coach.actor, { welcome: "Visit https://example.test" })).rejects.toThrow(/plain text/);
    await expect(saveBrand(db, coach.actor, { name: "<b>x</b>" })).rejects.toThrow(/plain text/);
  });
  it("defaults to nothing for a coach who set nothing", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db);
    expect(await brandOf(db, coach.id)).toEqual({ name: null, colour: null, welcome: null });
  });
});
