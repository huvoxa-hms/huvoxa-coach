import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach } from "./helpers";
import { brandOf, saveBrand, setLogo } from "@/lib/brand/service";
import { testCipher } from "./helpers";

describe("coachee app branding", () => {
  it("saves a name, a listed colour and a welcome line, and returns them", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db);
    await saveBrand(db, coach.actor, { name: " Van Wyk Coaching ", colour: "#7048e8", welcome: "Welcome. Small steps count." });
    expect(await brandOf(db, coach.id)).toEqual({ name: "Van Wyk Coaching", colour: "#7048e8", welcome: "Welcome. Small steps count.", logo: null });
  });
  it("refuses unlisted colours, links and markup", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db);
    await expect(saveBrand(db, coach.actor, { colour: "#ffffff" })).rejects.toThrow(/listed colours/);
    await expect(saveBrand(db, coach.actor, { welcome: "Visit https://example.test" })).rejects.toThrow(/plain text/);
    await expect(saveBrand(db, coach.actor, { name: "<b>x</b>" })).rejects.toThrow(/plain text/);
  });
  it("defaults to nothing for a coach who set nothing", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db);
    expect(await brandOf(db, coach.id)).toEqual({ name: null, colour: null, welcome: null, logo: null });
  });
  it("stores a PNG logo encrypted and refuses SVG and oversized files", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db); const cipher = testCipher();
    const png = "data:image/png;base64,iVBORw0KGgo=";
    await setLogo(db, cipher, coach.actor, png);
    expect((await brandOf(db, coach.id, cipher)).logo).toBe(png);
    expect((await brandOf(db, coach.id)).logo).toBeNull();
    await expect(setLogo(db, cipher, coach.actor, "data:image/svg+xml;base64,PHN2Zz4=")).rejects.toThrow(/PNG or JPEG/);
    await expect(setLogo(db, cipher, coach.actor, "data:image/png;base64," + "A".repeat(150_001))).rejects.toThrow();
    await setLogo(db, cipher, coach.actor, null);
    expect((await brandOf(db, coach.id, cipher)).logo).toBeNull();
  });
});
