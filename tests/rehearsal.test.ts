import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { createCoacheeAccess } from "@/lib/phase2/coachee-app";
import { buildInstructions, consentRehearsal, declineRehearsal, endRehearsal, offerRehearsal, openRehearsal, rehearsalsForCoach, startRehearsal, type Mint } from "@/lib/rehearsal/service";
import { rehearsals } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

const mint: Mint = async () => ({ value: "ek_test", expiresAt: 0 });
const input = { personaName: "Sam", scenario: "A team lead who has just been told their project is being cut and feels it was unfair.", mood: "resistant", voice: "marin", maxMinutes: 10 };

async function setup() {
  const db = await createTestDb(); const coach = await makeCoach(db); const coacheeId = await makeCoachee(db, testCipher(), coach.id);
  const { token } = await createCoacheeAccess(db, coach.actor, coacheeId);
  return { db, coach, coacheeId, token };
}

describe("rehearsal", () => {
  it("builds fixed safety rules into the persona", () => {
    const t = buildInstructions({ personaName: "Sam", scenario: "A tense talk about a missed deadline.", mood: "anxious" });
    expect(t).toContain("fictional");
    expect(t).toContain("step out of the role");
    expect(t).toContain("coaching feedback");
    expect(t).toContain("Arabic");
    expect(t).toContain("missed deadline");
  });
  it("needs a fictional name, a real scenario and sensible limits", async () => {
    const { db, coach, coacheeId } = await setup();
    await expect(offerRehearsal(db, coach.actor, coacheeId, { ...input, personaName: "S4m!" })).rejects.toThrow();
    await expect(offerRehearsal(db, coach.actor, coacheeId, { ...input, scenario: "short" })).rejects.toThrow();
    await expect(offerRehearsal(db, coach.actor, coacheeId, { ...input, maxMinutes: 45 })).rejects.toThrow();
    await expect(offerRehearsal(db, coach.actor, coacheeId, { ...input, voice: "robot" })).rejects.toThrow();
  });
  it("cannot start before the coachee consents, and only starts once", async () => {
    const { db, coach, coacheeId, token } = await setup();
    const { id } = await offerRehearsal(db, coach.actor, coacheeId, input);
    await expect(startRehearsal(db, token, id, mint)).rejects.toThrow(/Confirm/);
    await consentRehearsal(db, token, id);
    const s = await startRehearsal(db, token, id, mint);
    expect(s.secret).toBe("ek_test");
    expect(s.maxSeconds).toBe(600);
    await expect(startRehearsal(db, token, id, mint)).rejects.toThrow(/Confirm/);
  });
  it("a failed key request leaves it ready to try again", async () => {
    const { db, coach, coacheeId, token } = await setup();
    const { id } = await offerRehearsal(db, coach.actor, coacheeId, input);
    await consentRehearsal(db, token, id);
    await expect(startRehearsal(db, token, id, async () => { throw new Error("down"); })).rejects.toThrow("down");
    const [r] = await db.select().from(rehearsals).where(eq(rehearsals.id, id));
    expect(r!.status).toBe("consented");
  });
  it("a new offer replaces the open one; declined offers disappear", async () => {
    const { db, coach, coacheeId, token } = await setup();
    const a = await offerRehearsal(db, coach.actor, coacheeId, input);
    const b = await offerRehearsal(db, coach.actor, coacheeId, input);
    expect((await openRehearsal(db, token))?.id).toBe(b.id);
    await declineRehearsal(db, token, b.id);
    expect(await openRehearsal(db, token)).toBeNull();
    void a;
  });
  it("keeps the summary only when the coachee shares it, and the coach sees only that", async () => {
    const { db, coach, coacheeId, token } = await setup();
    const cipher = testCipher();
    const one = await offerRehearsal(db, coach.actor, coacheeId, input);
    await consentRehearsal(db, token, one.id); await startRehearsal(db, token, one.id, mint);
    await endRehearsal(db, cipher, token, one.id, { seconds: 300, summary: "Practised staying calm.", share: false });
    const two = await offerRehearsal(db, coach.actor, coacheeId, input);
    await consentRehearsal(db, token, two.id); await startRehearsal(db, token, two.id, mint);
    await endRehearsal(db, cipher, token, two.id, { seconds: 99999, summary: "Practised staying calm.", share: true });
    const list = await rehearsalsForCoach(db, cipher, coach.actor, coacheeId);
    const s1 = list.find((x) => x.id === one.id)!; const s2 = list.find((x) => x.id === two.id)!;
    expect(s1.summary).toBeNull();
    expect(s2.summary).toBe("Practised staying calm.");
    expect(s2.seconds).toBeLessThanOrEqual(660);
    const [raw] = await db.select().from(rehearsals).where(eq(rehearsals.id, one.id));
    expect(raw!.summaryEnc).toBeNull();
  });
  it("another coach cannot offer a practice to this coachee", async () => {
    const { db, coacheeId } = await setup(); const other = await makeCoach(db);
    await expect(offerRehearsal(db, other.actor, coacheeId, input)).rejects.toThrow();
  });
});
