import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { createCoacheeAccess } from "@/lib/phase2/coachee-app";
import { requestDeletion } from "@/lib/phase2/data-request";
import { sendFromCoachee } from "@/lib/messages/service";
import { signalsForCoach } from "@/lib/watch/signals";
import { coachees } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

const cipher = testCipher();
describe("coach signals from the coachee app", () => {
  it("shows data requests and unread messages first", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db); const id = await makeCoachee(db, cipher, coach.id);
    await db.update(coachees).set({ status: "active" }).where(eq(coachees.id, id));
    const { token } = await createCoacheeAccess(db, coach.actor, id);
    await requestDeletion(db, token); await sendFromCoachee(db, cipher, token, "Hi");
    const codes = (await signalsForCoach(db, coach.id)).map((s) => s.code);
    expect(codes).toContain("data-request"); expect(codes).toContain("unread");
  });
});
