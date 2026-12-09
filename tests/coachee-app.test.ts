import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { coacheeNotes, coachees, consents, debriefs, goals, sessions } from "@/lib/db/schema";
import { MemoryStorage } from "@/lib/pipeline/storage";
import { addNote, coacheeHome, createCoacheeAccess, deleteNote, getCoacheeFeedback, revokeCoacheeAccess, saveCoacheeFeedback, shareNote, sharedFromCoachee } from "@/lib/phase2/coachee-app";
import { deleteCoachee } from "@/lib/retention/coachee";
import { AccessDenied } from "@/lib/security/access";

async function world() {
  const db = await createTestDb();
  const cipher = testCipher();
  const coach = await makeCoach(db);
  const coacheeId = await makeCoachee(db, cipher, coach.id);
  await db.insert(goals).values({ coacheeId, text: "Delegate the month-end close", evidenceBehaviour: "No takeover" });
  const [s] = await db.insert(sessions).values({ coachId: coach.id, coacheeId, number: 1 }).returning();
  const { token } = await createCoacheeAccess(db, coach.actor, coacheeId);
  return { db, cipher, coach, coacheeId, sessionId: s!.id, token };
}

describe("coachee app", () => {
  it("keeps notes private unless sent, always shares topics, and stores them encrypted", async () => {
    const w = await world();
    await addNote(w.db, w.cipher, w.token, { text: "Private worry about my manager", kind: "note", share: false });
    await addNote(w.db, w.cipher, w.token, { text: "Ask about delegating", kind: "topic", share: false });
    const raw = await w.db.select().from(coacheeNotes);
    expect(JSON.stringify(raw)).not.toContain("worry");
    const shared = await sharedFromCoachee(w.db, w.cipher, w.coach.actor, w.coacheeId);
    expect(shared.map((n) => n.text)).toEqual(["Ask about delegating"]);
    const home = await coacheeHome(w.db, w.cipher, w.token);
    await shareNote(w.db, w.token, home!.notes.find((n) => n.kind === "note")!.id);
    expect((await sharedFromCoachee(w.db, w.cipher, w.coach.actor, w.coacheeId)).length).toBe(2);
  });

  it("shows the coachee their goal but never the debrief, scores or flags, and feedback only once approved", async () => {
    const w = await world();
    const [c] = await w.db.insert(consents).values({ coacheeId: w.coacheeId, coachId: w.coach.id, kind: "recording", formVersion: "t", textHash: "t" }).returning();
    await w.db.update(sessions).set({ status: "analysed", consentId: c!.id }).where(eq(sessions.id, w.sessionId));
    await w.db.insert(debriefs).values({ sessionId: w.sessionId, summary: "SECRET SUMMARY", layerCoverage: {}, questionCoverage: [], missedOpportunities: [], goalQuality: {}, coachFeedback: { went_well: [], improve: ["COACH WEAKNESS"] }, riskFlags: [{ quote: "RISK" }], nextFocus: [] });
    await saveCoacheeFeedback(w.db, w.cipher, w.coach.actor, w.sessionId, "You are moving from doing to enabling.", false);
    let home = await coacheeHome(w.db, w.cipher, w.token);
    expect(home!.goal!.text).toContain("Delegate");
    expect(home!.feedback).toHaveLength(0);
    await saveCoacheeFeedback(w.db, w.cipher, w.coach.actor, w.sessionId, "You are moving from doing to enabling.", true);
    home = await coacheeHome(w.db, w.cipher, w.token);
    expect(home!.feedback[0]!.text).toContain("enabling");
    const text = JSON.stringify(home);
    for (const bad of ["SECRET SUMMARY", "COACH WEAKNESS", "RISK"]) expect(text).not.toContain(bad);
    expect((await getCoacheeFeedback(w.db, w.cipher, w.coach.actor, w.sessionId))!.approved).toBe(true);
  });

  it("refuses unknown, revoked and expired links, and links for someone else's coachee", async () => {
    const w = await world();
    expect(await coacheeHome(w.db, w.cipher, "nope")).toBeNull();
    await expect(addNote(w.db, w.cipher, "nope", { text: "x", kind: "note", share: false })).rejects.toThrow();
    const other = await makeCoach(w.db);
    await expect(createCoacheeAccess(w.db, other.actor, w.coacheeId)).rejects.toThrow(AccessDenied);
    await revokeCoacheeAccess(w.db, w.coach.actor, w.coacheeId);
    expect(await coacheeHome(w.db, w.cipher, w.token)).toBeNull();
  });

  it("only touches the owner's own notes, and validates input", async () => {
    const w = await world();
    const cid2 = await makeCoachee(w.db, w.cipher, w.coach.id, "Coachee B");
    const t2 = (await createCoacheeAccess(w.db, w.coach.actor, cid2)).token;
    await addNote(w.db, w.cipher, w.token, { text: "mine", kind: "note", share: false });
    const id = (await coacheeHome(w.db, w.cipher, w.token))!.notes[0]!.id;
    await deleteNote(w.db, t2, id); // someone else's link cannot delete it
    expect((await coacheeHome(w.db, w.cipher, w.token))!.notes).toHaveLength(1);
    await expect(addNote(w.db, w.cipher, w.token, { text: "  ", kind: "note", share: false })).rejects.toThrow();
    await expect(addNote(w.db, w.cipher, w.token, { text: "x".repeat(4001), kind: "note", share: false })).rejects.toThrow();
  });

  it("feedback needs a finished debrief and the coach's own session", async () => {
    const w = await world();
    await expect(saveCoacheeFeedback(w.db, w.cipher, w.coach.actor, w.sessionId, "x", true)).rejects.toThrow(/debrief/);
    const other = await makeCoach(w.db);
    await expect(saveCoacheeFeedback(w.db, w.cipher, other.actor, w.sessionId, "x", true)).rejects.toThrow(AccessDenied);
  });

  it("is removed with the coachee on deletion", async () => {
    const w = await world();
    await addNote(w.db, w.cipher, w.token, { text: "hello", kind: "note", share: true });
    const r = await deleteCoachee(w.db, new MemoryStorage(), w.coach.id, w.coacheeId);
    expect(r.coacheeNotes).toBe(1);
    expect(await w.db.select().from(coacheeNotes)).toHaveLength(0);
    expect(await coacheeHome(w.db, w.cipher, w.token)).toBeNull();
    expect(await w.db.select().from(coachees)).toHaveLength(0);
  });
});
