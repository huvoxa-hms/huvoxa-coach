import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { createCoacheeAccess } from "@/lib/phase2/coachee-app";
import { addReport, myReports, setReportShared, sharedReports, sharedReportTexts, saveMyProfile } from "@/lib/phase2/reports";

const cipher = testCipher();
const text = "Leadership profile: strong strategic thinking, lower on delegating. ".repeat(3);

describe("coachee reports", () => {
  it("are private until released, then visible to the coach and the AI input", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db); const id = await makeCoachee(db, cipher, coach.id);
    const { token } = await createCoacheeAccess(db, coach.actor, id);
    await addReport(db, cipher, token, "My 360", text, false);
    expect(await sharedReports(db, cipher, coach.actor, id)).toHaveLength(0);
    expect(await sharedReportTexts(db, cipher, id)).toHaveLength(0);
    const [r] = await myReports(db, token);
    await setReportShared(db, token, r!.id, true);
    expect((await sharedReports(db, cipher, coach.actor, id))[0]!.title).toBe("My 360");
    expect(await sharedReportTexts(db, cipher, id)).toHaveLength(1);
    await setReportShared(db, token, r!.id, false);
    expect(await sharedReports(db, cipher, coach.actor, id)).toHaveLength(0);
  });
  it("rejects empty text and other coaches", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db); const id = await makeCoachee(db, cipher, coach.id);
    const { token } = await createCoacheeAccess(db, coach.actor, id);
    await expect(addReport(db, cipher, token, "x", "short", false)).rejects.toThrow(/read any text/);
    const other = await makeCoach(db);
    await expect(sharedReports(db, cipher, other.actor, id)).rejects.toThrow();
    await saveMyProfile(db, token, "  Debri ");
  });
});
