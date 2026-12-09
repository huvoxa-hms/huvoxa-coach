import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { questions } from "@/lib/db/schema";
import { addQuestion, deleteQuestion, hiddenIds, listLibrary, setHidden, updateQuestion } from "@/lib/library/questions";
import { createCustomAssessment, deleteCustomAssessment, requestFramework, resolveAssessment } from "@/lib/library/assessments";
import { importAssessment } from "@/lib/assessments/import";
import { interpret } from "@/lib/assessments/registry";

const good = { layer: "change", checkpoint: "stakes", text: "What would it cost you to leave this as it is?", intent: "Surface the stakes" };

describe("question library", () => {
  it("adds, validates and scopes questions per coach", async () => {
    const db = await createTestDb();
    const a = await makeCoach(db), b = await makeCoach(db);
    await addQuestion(db, a.actor, good);
    expect((await listLibrary(db, a.actor)).some((q) => q.text === good.text && q.own)).toBe(true);
    expect((await listLibrary(db, b.actor)).some((q) => q.text === good.text)).toBe(false);
    await expect(addQuestion(db, a.actor, good)).rejects.toThrow(/already/);
    await expect(addQuestion(db, a.actor, { ...good, text: "no mark here at all" })).rejects.toThrow(/question mark/);
    await expect(addQuestion(db, a.actor, { ...good, checkpoint: "chemistry call", text: "Another question for you?" })).rejects.toThrow(/checkpoint/);
  });
  it("lets a coach edit and delete only their own", async () => {
    const db = await createTestDb();
    const a = await makeCoach(db), b = await makeCoach(db);
    const q = await addQuestion(db, a.actor, good);
    await expect(updateQuestion(db, b.actor, q.id, { ...good, text: "Taking over your question?" })).rejects.toThrow(/own/);
    await expect(deleteQuestion(db, b.actor, q.id)).rejects.toThrow(/own/);
    await updateQuestion(db, a.actor, q.id, { ...good, text: "What would change if you acted now?" });
    await deleteQuestion(db, a.actor, q.id);
    expect(await db.select().from(questions).where(eq(questions.id, q.id))).toHaveLength(0);
  });
  it("hiding a built-in question affects only that coach", async () => {
    const db = await createTestDb();
    const a = await makeCoach(db), b = await makeCoach(db);
    const [seed] = await db.insert(questions).values({ layer: "insight", checkpoint: "drivers", text: "What energises you at work?", intent: "Drivers", seed: true }).returning();
    await setHidden(db, a.actor, seed!.id, true);
    expect((await hiddenIds(db, a.id)).has(seed!.id)).toBe(true);
    expect((await listLibrary(db, a.actor)).find((q) => q.id === seed!.id)?.active).toBe(false);
    expect((await listLibrary(db, b.actor)).find((q) => q.id === seed!.id)?.active).toBe(true);
    await setHidden(db, a.actor, seed!.id, false);
    expect((await listLibrary(db, a.actor)).find((q) => q.id === seed!.id)?.active).toBe(true);
  });
  it("cannot hide another coach's private question", async () => {
    const db = await createTestDb();
    const a = await makeCoach(db), b = await makeCoach(db);
    const q = await addQuestion(db, a.actor, good);
    await expect(setHidden(db, b.actor, q.id, true)).rejects.toThrow(/not found/);
  });
});

describe("custom assessments", () => {
  const input = { name: "Team Styles", publisher: "Me", scales: "Driver, Analyst\nSupporter", licence: true };
  it("requires the licence statement", async () => {
    const db = await createTestDb();
    const a = await makeCoach(db);
    await expect(createCustomAssessment(db, a.actor, { ...input, licence: false })).rejects.toThrow(/licensed/);
    await expect(createCustomAssessment(db, a.actor, { ...input, scales: "Only one" })).rejects.toThrow(/scales/);
  });
  it("imports raw scores and gives no interpretation", async () => {
    const db = await createTestDb();
    const a = await makeCoach(db);
    const cid = await makeCoachee(db, testCipher(), a.id);
    const p = await createCustomAssessment(db, a.actor, input);
    const row = await importAssessment(db, a.id, cid, p.id, "scale,score\nDriver,80\nAnalyst,50\nSupporter,20");
    expect(row.scores.driver).toBe(80);
    const plugin = (await resolveAssessment(db, a.id, p.id))!;
    expect(interpret(plugin, row.scores).mode).toBe("raw_only");
  });
  it("is invisible and unusable to other coaches", async () => {
    const db = await createTestDb();
    const a = await makeCoach(db), b = await makeCoach(db);
    const cid = await makeCoachee(db, testCipher(), b.id);
    const p = await createCustomAssessment(db, a.actor, input);
    expect(await resolveAssessment(db, b.id, p.id)).toBeUndefined();
    await expect(importAssessment(db, b.id, cid, p.id, "scale,score\nDriver,1\nAnalyst,2\nSupporter,3")).rejects.toThrow();
    await expect(deleteCustomAssessment(db, b.actor, p.id)).rejects.toThrow(/not found/);
    await deleteCustomAssessment(db, a.actor, p.id);
    expect(await resolveAssessment(db, a.id, p.id)).toBeUndefined();
  });
  it("records framework requests", async () => {
    const db = await createTestDb();
    const a = await makeCoach(db);
    await requestFramework(db, a.actor, { toolName: "DISC", note: "please" });
    await expect(requestFramework(db, a.actor, { toolName: " ", note: "" })).rejects.toThrow(/Name/);
  });
});
