import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { createCoacheeAccess } from "@/lib/phase2/coachee-app";
import { buildInstructions, cleanTranscript, consentStanding, createStandingPractice, deleteMyTranscript, deleteTranscriptAsCoach, endRehearsal, myPractices, purgeExpiredTranscripts, rehearsalsForCoach, setStandingAccess, standingStatus, startRehearsal, withdrawStanding, openRehearsal, type Mint } from "@/lib/rehearsal/service";
import { rehearsals } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

const mint: Mint = async () => ({ value: "ek_test", expiresAt: 0 });
const sc = { personaName: "Sam", scenario: "A team lead who has just been told their project is being cut and feels it was unfair.", mood: "resistant", voice: "marin" };
const cipher = testCipher();

async function setup(weekly = 3) {
  const db = await createTestDb(); const coach = await makeCoach(db); const coacheeId = await makeCoachee(db, cipher, coach.id);
  const { token } = await createCoacheeAccess(db, coach.actor, coacheeId);
  await setStandingAccess(db, coach.actor, coacheeId, { enabled: true, weekly, minutes: 10, scenarios: [sc] });
  return { db, coach, coacheeId, token };
}
const turns = [{ who: "me", text: "Hello Sam" }, { who: "partner", text: "Hi. What is this about?" }, { who: "me", text: "  " }];

describe("standing practice", () => {
  it("an open session needs no coach scenario; limits are validated", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db); const id = await makeCoachee(db, cipher, coach.id);
    await setStandingAccess(db, coach.actor, id, { enabled: true, weekly: 3, minutes: 10, scenarios: [] });
    const { token } = await createCoacheeAccess(db, coach.actor, id);
    await consentStanding(db, token);
    const { id: pid } = await createStandingPractice(db, token, "open");
    const [row] = await db.select().from(rehearsals).where(eq(rehearsals.id, pid));
    expect(row!.scenario).toMatch(/Open session/);
    expect(buildInstructions({ personaName: row!.personaName, scenario: row!.scenario, mood: row!.mood })).toContain("There is no fixed scenario");
    await expect(setStandingAccess(db, coach.actor, id, { enabled: false, weekly: 30, minutes: 10, scenarios: [] })).rejects.toThrow();
    await expect(setStandingAccess(db, coach.actor, id, { enabled: false, weekly: 3, minutes: 60, scenarios: [] })).rejects.toThrow();
  });
  it("needs the coachee's consent before a practice can be created or started", async () => {
    const { db, token } = await setup();
    const st = await standingStatus(db, token);
    expect(st!.consented).toBe(false);
    await expect(createStandingPractice(db, token, st!.scenarios[0]!.id)).rejects.toThrow(/terms/);
    await consentStanding(db, token);
    const { id } = await createStandingPractice(db, token, st!.scenarios[0]!.id);
    expect((await startRehearsal(db, token, id, mint)).maxSeconds).toBe(600);
  });
  it("stops at the weekly limit; a failed start does not use the allowance", async () => {
    const { db, token } = await setup(2);
    await consentStanding(db, token);
    const sid = (await standingStatus(db, token))!.scenarios[0]!.id;
    const a = await createStandingPractice(db, token, sid);
    await expect(startRehearsal(db, token, a.id, async () => { throw new Error("down"); })).rejects.toThrow("down");
    expect((await standingStatus(db, token))!.remaining).toBe(2);
    for (let i = 0; i < 2; i++) { const p = await createStandingPractice(db, token, sid); await startRehearsal(db, token, p.id, mint); }
    expect((await standingStatus(db, token))!.remaining).toBe(0);
    await expect(createStandingPractice(db, token, sid)).rejects.toThrow(/used/);
  });
  it("switching off blocks new practices; standing rows are not shown as one-off offers", async () => {
    const { db, coach, coacheeId, token } = await setup();
    await consentStanding(db, token);
    const sid = (await standingStatus(db, token))!.scenarios[0]!.id;
    const { id } = await createStandingPractice(db, token, sid);
    expect(await openRehearsal(db, token)).toBeNull();
    await setStandingAccess(db, coach.actor, coacheeId, { enabled: false, weekly: 3, minutes: 10, scenarios: [sc] });
    await expect(startRehearsal(db, token, id, mint)).rejects.toThrow();
  });
  it("stores the transcript encrypted; coachee and coach can read it; empty turns are dropped", async () => {
    const { db, coach, coacheeId, token } = await setup();
    await consentStanding(db, token);
    const { id } = await createStandingPractice(db, token, (await standingStatus(db, token))!.scenarios[0]!.id);
    await startRehearsal(db, token, id, mint);
    await endRehearsal(db, cipher, token, id, { seconds: 120, share: false, transcript: turns });
    const [row] = await db.select().from(rehearsals).where(eq(rehearsals.id, id));
    expect(row!.transcriptEnc).toBeTruthy();
    expect(row!.transcriptEnc).not.toContain("Hello Sam");
    expect(row!.retainUntil!.getTime()).toBeGreaterThan(Date.now() + 360 * 86_400_000);
    expect((await myPractices(db, cipher, token))[0]!.transcript).toHaveLength(2);
    expect((await rehearsalsForCoach(db, cipher, coach.actor, coacheeId))[0]!.transcript![0]!.text).toBe("Hello Sam");
  });
  it("either side can delete a transcript; the 12-month purge removes expired ones", async () => {
    const { db, coach, coacheeId, token } = await setup();
    await consentStanding(db, token);
    const sid = (await standingStatus(db, token))!.scenarios[0]!.id;
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) { const p = await createStandingPractice(db, token, sid); await startRehearsal(db, token, p.id, mint); await endRehearsal(db, cipher, token, p.id, { seconds: 60, share: false, transcript: turns }); ids.push(p.id); }
    await deleteMyTranscript(db, token, ids[0]!);
    await deleteTranscriptAsCoach(db, coach.actor, coacheeId, ids[1]!);
    await db.update(rehearsals).set({ retainUntil: new Date(Date.now() - 1000) }).where(eq(rehearsals.id, ids[2]!));
    expect(await purgeExpiredTranscripts(db)).toBe(1);
    for (const i of ids) { const [r] = await db.select().from(rehearsals).where(eq(rehearsals.id, i)); expect(r!.transcriptEnc).toBeNull(); expect(r!.transcriptDeletedAt).toBeTruthy(); }
  });
  it("withdrawing stops practice and can delete everything", async () => {
    const { db, token } = await setup();
    await consentStanding(db, token);
    const sid = (await standingStatus(db, token))!.scenarios[0]!.id;
    const p = await createStandingPractice(db, token, sid); await startRehearsal(db, token, p.id, mint);
    await endRehearsal(db, cipher, token, p.id, { seconds: 60, share: false, transcript: turns });
    await withdrawStanding(db, token, true);
    expect((await standingStatus(db, token))!.consented).toBe(false);
    expect((await myPractices(db, cipher, token))[0]!.transcript).toBeNull();
  });
  it("cleans transcripts: roles, empties, length", () => {
    expect(cleanTranscript("x")).toEqual([]);
    expect(cleanTranscript([{ who: "robot", text: "a" }, { who: "me", text: "x".repeat(5000) }])).toHaveLength(1);
    expect(cleanTranscript([{ who: "me", text: "x".repeat(5000) }])[0]!.text).toHaveLength(4000);
  });
});

import { recordTimeline } from "@/lib/record/timeline";
describe("record timeline", () => {
  it("lists a finished practice for the coach", async () => {
    const { db, coach, coacheeId, token } = await setup();
    await consentStanding(db, token);
    const p = await createStandingPractice(db, token, (await standingStatus(db, token))!.scenarios[0]!.id);
    await startRehearsal(db, token, p.id, mint);
    await endRehearsal(db, cipher, token, p.id, { seconds: 60, share: false, transcript: turns });
    const t = await recordTimeline(db, coach.actor, coacheeId);
    expect(t.some((x) => x.kind === "practice" && x.detail === "transcript kept")).toBe(true);
  });
});

import { practiceCredits, MAX_WEEKLY } from "@/lib/rehearsal/service";
import { coachProfiles } from "@/lib/db/schema";
describe("limits and credits", () => {
  it("caps weekly and minutes", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db); const id = await makeCoachee(db, cipher, coach.id);
    await expect(setStandingAccess(db, coach.actor, id, { enabled: false, weekly: MAX_WEEKLY + 1, minutes: 10, scenarios: [] })).rejects.toThrow();
    await expect(setStandingAccess(db, coach.actor, id, { enabled: false, weekly: 3, minutes: 16, scenarios: [] })).rejects.toThrow();
  });
  it("charges credits when a practice starts, not before, and refuses when there are none", async () => {
    const { db, coach, coacheeId, token } = await setup();
    const bal = async () => (await db.select().from(coachProfiles).where(eq(coachProfiles.userId, coach.id)))[0]!.creditsBalance;
    expect(practiceCredits(10)).toBe(13);
    await consentStanding(db, token);
    const sid = (await standingStatus(db, token))!.scenarios[0]!.id;
    const a = await createStandingPractice(db, token, sid);
    expect(await bal()).toBe(100);
    await startRehearsal(db, token, a.id, mint);
    expect(await bal()).toBe(87);
    await db.update(coachProfiles).set({ creditsBalance: 2 }).where(eq(coachProfiles.userId, coach.id));
    const b = await createStandingPractice(db, token, sid);
    await expect(startRehearsal(db, token, b.id, mint)).rejects.toThrow(/credits/);
    expect(await bal()).toBe(2);
    expect((await standingStatus(db, token))!.remaining).toBe(2);
    void coacheeId;
  });
});
