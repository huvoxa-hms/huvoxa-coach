import { describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { aiRequests, coachees, consents, debriefs, deidRuns, goals, missedItems, questions, recordings, sessions, transcripts, vaultEntities, assessmentResults, supervisorShares } from "@/lib/db/schema";
import { SEED_QUESTIONS } from "@/lib/model/seed-questions";
import { MemoryStorage } from "@/lib/pipeline/storage";
import { MockTranscription } from "@/lib/pipeline/transcription";
import { approveForAi, finishRecording, processSession, startRecording, type PipelineDeps } from "@/lib/pipeline/process";
import { buildBriefing } from "@/lib/pipeline/briefing";
import { grantRecordingConsent, withdrawConsent } from "@/lib/pipeline/consent";
import { runDebrief } from "@/lib/pipeline/debrief";
import { MockProvider } from "@/lib/ai/provider";
import { GatewayBlocked, makeStructured, runAi } from "@/lib/ai/gateway";
import { UnresolvedFlagsError } from "@/lib/privacy/deidentify";
import { sweepDueRecordings } from "@/lib/retention/audio";
import { deleteCoachee } from "@/lib/retention/coachee";
import { sha256Hex } from "@/lib/security/crypto";
import { loadVault } from "@/lib/privacy/vault";

const REAL = ["Thandi", "Nkosi", "Sipho", "Dlamini", "Meridian", "Anna", "Rooyen", "Dubai"];

async function world() {
  const db = await createTestDb();
  const cipher = testCipher();
  const storage = new MemoryStorage();
  const coach = await makeCoach(db);
  const coacheeId = await makeCoachee(db, cipher, coach.id);
  await db.insert(questions).values(SEED_QUESTIONS.map((q) => ({ ...q, seed: true })));
  await db.update(coachees).set({ contractAgreedAt: new Date(), driversExploredAt: new Date() }).where(eq(coachees.id, coacheeId));
  await db.insert(goals).values({
    coacheeId, text: "Let Sipho own the month-end close at Meridian Foods",
    evidenceBehaviour: "No takeover in three days", evidencePerception: "Team says decisions are theirs", evidenceImpact: "Close in six days",
  });
  const [s] = await db.insert(sessions).values({ coachId: coach.id, coacheeId, number: 1 }).returning();
  const transcriber = new MockTranscription([
    { startSec: 0, text: "Thandi, last time you committed to letting Sipho run the close at Meridian Foods. How did it go?", speakerIndex: 0, coachSimilarity: 0.9 },
    { startSec: 20, text: "I stepped in again on day two. I just can't trust the numbers when I'm not in the room. Anna van Rooyen expects zero errors.", speakerIndex: 1, coachSimilarity: 0.1 },
    { startSec: 60, text: "Some weeks I feel I can't keep going like this. I spoke to Pieter Botha about it.", speakerIndex: 1, coachSimilarity: 0.1 },
    { startSec: 90, text: "What did stepping in cost you?", speakerIndex: 0, coachSimilarity: 0.9 },
  ]);
  const deps: PipelineDeps = { db, cipher, storage, transcriber };
  return { db, cipher, storage, coach, coacheeId, sessionId: s!.id, deps };
}

async function toApproval(w: Awaited<ReturnType<typeof world>>) {
  await buildBriefing(w.db, w.coach.id, w.sessionId);
  await grantRecordingConsent(w.db, w.coach.actor, w.sessionId);
  await startRecording(w.deps, w.coach.actor, w.sessionId);
  await finishRecording(w.deps, w.coach.actor, w.sessionId, 1234, [{ atSeconds: 61, tag: "Personal topic" }]);
  const result = await processSession(w.deps, w.sessionId, "Debri van Wyk");
  return result;
}

describe("session pipeline, end to end", () => {
  it("cannot reach a recording state without a stored consent (database rule)", async () => {
    const w = await world();
    const err = await w.db.update(sessions).set({ status: "recording" }).where(eq(sessions.id, w.sessionId)).then(() => null, (e) => e);
    expect(String((err as { cause?: Error }).cause?.message ?? err)).toMatch(/consent_before_recording/);
  });

  it("will not start recording before consent", async () => {
    const w = await world();
    await buildBriefing(w.db, w.coach.id, w.sessionId);
    await expect(startRecording(w.deps, w.coach.actor, w.sessionId)).rejects.toThrow(/consent/i);
  });

  it("briefing uses neutral labels only and proposes the current layer from the data", async () => {
    const w = await world();
    const b = await buildBriefing(w.db, w.coach.id, w.sessionId);
    expect(b.coacheeLabel).toBe("Coachee A");
    expect(b.currentLayer).toBe("change");
    expect(b.keyQuestions.length).toBeGreaterThan(0);
  });

  it("transcribes, deletes the audio at once, and keeps the raw transcript encrypted", async () => {
    const w = await world();
    const r = await toApproval(w);
    expect(r.audioDeleted).toBe(true);
    expect(w.storage.objects.size).toBe(0);
    const [rec] = await w.db.select().from(recordings).where(eq(recordings.sessionId, w.sessionId));
    expect(rec!.status).toBe("deleted");
    expect(rec!.deletedAt).not.toBeNull();
    expect(rec!.deletionLog.at(-1)!.result).toBe("deleted");
    const [t] = await w.db.select().from(transcripts).where(eq(transcripts.sessionId, w.sessionId));
    expect(t!.rawEnc).not.toContain("Thandi");
    expect(r.flags).toBe(1); // "Pieter Botha" is not in the vault, so the coach must review it
    expect(r.needsSpeakerConfirmation).toBe(false);
  });

  it("keeps the audio only for the 24 hour backstop when transcription fails, then the sweep deletes it", async () => {
    const w = await world();
    w.deps.transcriber = { name: "broken", transcribe: async () => { throw new Error("provider down"); } };
    await buildBriefing(w.db, w.coach.id, w.sessionId);
    await grantRecordingConsent(w.db, w.coach.actor, w.sessionId);
    await startRecording(w.deps, w.coach.actor, w.sessionId);
    await finishRecording(w.deps, w.coach.actor, w.sessionId, 10);
    await expect(processSession(w.deps, w.sessionId)).rejects.toThrow("provider down");
    expect(w.storage.objects.size).toBe(1);
    const early = await sweepDueRecordings(w.db, w.storage, new Date());
    expect(early.deleted).toBe(0);
    const later = await sweepDueRecordings(w.db, w.storage, new Date(Date.now() + 25 * 3600 * 1000));
    expect(later.deleted).toBe(1);
    expect(w.storage.objects.size).toBe(0);
  });

  it("requires every flagged item to be reviewed before approval", async () => {
    const w = await world();
    await toApproval(w);
    await expect(approveForAi(w.deps, w.coach.actor, w.sessionId)).rejects.toThrow(UnresolvedFlagsError);
  });

  it("sends the AI nothing identifying, and stores the debrief and carry-over", async () => {
    const w = await world();
    await toApproval(w);
    const { runId, text } = await approveForAi(w.deps, w.coach.actor, w.sessionId, [{ segment: 2, resolution: { flagIndex: 0, action: "redact" } }]);
    for (const name of REAL) expect(text).not.toContain(name);
    expect(text).not.toContain("Pieter");
    expect(text).toContain("Coachee A");

    const qs = await w.db.select().from(questions).where(eq(questions.layer, "change"));
    const reply = JSON.stringify({
      summary: "Coachee A stepped in again and sees the cost.",
      layer_coverage: { relationship: 10, insight: 20, change: 60, transfer: 10 },
      questions: qs.map((q, i) => ({ id: q.id, asked: i === 0 })),
      missed_opportunities: [
        { quote: "I just can't trust the numbers when I'm not in the room.", why: "Opened a door on trust.", suggested_question: "What would have to be true for you to trust them?" },
        { quote: "I will quit tomorrow", why: "Made up by the model", suggested_question: "n/a" },
      ],
      goal_quality: { specific: "yes", observable: "yes", owned: "yes", tied_to_moment: "partly" },
      commitments: [{ trigger: "A number looks wrong on day two", action: "Ask one question first", fallback: "Call the coach" }],
      coach_feedback: { went_well: ["Held the experiment to a trigger"], improve: ["Stay with one opening longer"] },
      boundary_flags: [],
      risk_flags: [{ quote: "Some weeks I feel I can't keep going like this.", note: "Possible wellbeing signal" }],
      next_focus: ["Explore what trust means before planning"],
    });
    const provider = new MockProvider(reply);
    const out = await runDebrief({ db: w.db, cipher: w.cipher, providerOverride: provider }, w.coach.actor, w.sessionId);
    expect(out.layer_coverage.change).toBe(60);

    // What the AI actually received contained no real name, from the transcript or from the goal text.
    const sent = provider.received.map((r) => r.system + r.user).join("\n");
    for (const name of REAL) expect(sent).not.toContain(name);
    expect(sent).toContain("Coachee A");
    expect(sent).toContain("<transcript>");

    const [d] = await w.db.select().from(debriefs).where(eq(debriefs.sessionId, w.sessionId));
    const missed = d!.missedOpportunities as { quote: string; verified: boolean }[];
    expect(missed[0]!.verified).toBe(true);
    expect(missed[1]!.verified).toBe(false); // invented quote is marked, not trusted
    const risk = d!.riskFlags as { verified: boolean }[];
    expect(risk).toHaveLength(1); // risk flags are never dropped
    expect(risk[0]!.verified).toBe(true);

    const [req] = await w.db.select().from(aiRequests).where(eq(aiRequests.sessionId, w.sessionId));
    expect(req!.deidRunId).toBe(runId);
    expect(req!.creditsCharged).toBe(3);

    const [t] = await w.db.select().from(transcripts).where(eq(transcripts.sessionId, w.sessionId));
    expect(t!.rawEnc).toBeNull(); // raw transcript purged after analysis
    expect(t!.rawPurgedAt).not.toBeNull();
    const [s] = await w.db.select().from(sessions).where(eq(sessions.id, w.sessionId));
    expect(s!.status).toBe("analysed");

    // Missed items become the first things in the next briefing.
    const carried = await w.db.select().from(missedItems).where(eq(missedItems.coacheeId, w.coacheeId));
    expect(carried.length).toBeGreaterThan(1);
    const [s2] = await w.db.insert(sessions).values({ coachId: w.coach.id, coacheeId: w.coacheeId, number: 2 }).returning();
    const next = await buildBriefing(w.db, w.coach.id, s2!.id);
    expect(next.carriedOver.some((c) => c.text.includes("trust them"))).toBe(true);
    // The question missed last time is offered first.
    const missedQ = (d!.questionCoverage as { questionId: string; asked: boolean }[]).filter((q) => !q.asked).map((q) => q.questionId);
    expect(missedQ).toContain(next.keyQuestions[0]!.id);
  });

  it("refuses text that is not the approved version (tampering)", async () => {
    const w = await world();
    await toApproval(w);
    await approveForAi(w.deps, w.coach.actor, w.sessionId, [{ segment: 2, resolution: { flagIndex: 0, action: "redact" } }]);
    await w.db.update(transcripts).set({ segments: [{ speaker: "coach", startSec: 0, text: "edited after approval" }] }).where(eq(transcripts.sessionId, w.sessionId));
    await expect(runDebrief({ db: w.db, cipher: w.cipher, providerOverride: new MockProvider("{}") }, w.coach.actor, w.sessionId)).rejects.toThrow(/approved version/);
  });

  it("withdrawing consent deletes audio and leaves a notes-only session", async () => {
    const w = await world();
    await buildBriefing(w.db, w.coach.id, w.sessionId);
    await grantRecordingConsent(w.db, w.coach.actor, w.sessionId);
    await startRecording(w.deps, w.coach.actor, w.sessionId);
    expect(w.storage.objects.size).toBe(1);
    await withdrawConsent(w.db, w.storage, w.coach.actor, w.sessionId);
    expect(w.storage.objects.size).toBe(0);
    const [s] = await w.db.select().from(sessions).where(eq(sessions.id, w.sessionId));
    expect(s!.status).toBe("notes_only");
    const [c] = await w.db.select().from(consents).where(eq(consents.sessionId, w.sessionId));
    expect(c!.withdrawnAt).not.toBeNull();
  });
});

describe("AI gateway guarantees", () => {
  async function approved() {
    const w = await world();
    await toApproval(w);
    const a = await approveForAi(w.deps, w.coach.actor, w.sessionId, [{ segment: 2, resolution: { flagIndex: 0, action: "redact" } }]);
    return { w, ...a };
  }
  const ctx = (w: Awaited<ReturnType<typeof world>>, over = {}) => ({ db: w.db, cipher: w.cipher, coachId: w.coach.id, sessionId: w.sessionId, purpose: "debrief" as const, instruction: "go", providerOverride: new MockProvider("{}"), ...over });

  it("blocks text that has not been approved", async () => {
    const w = await world();
    await toApproval(w);
    const [run] = await w.db.select().from(deidRuns).where(eq(deidRuns.sessionId, w.sessionId));
    const fake = "anything" as never;
    await expect(runAi(ctx(w), { class: "deidentified_text", text: fake, deidRunId: run!.id })).rejects.toThrow(GatewayBlocked);
  });
  it("blocks text that changed after approval", async () => {
    const { w, runId, text } = await approved();
    await expect(runAi(ctx(w), { class: "deidentified_text", text: (text + " extra") as never, deidRunId: runId })).rejects.toThrow(/changed after/);
  });
  it("blocks structured data that contains an identifier", async () => {
    const w = await world();
    const vault = await loadVault(w.db, w.cipher, w.coacheeId);
    expect(() => makeStructured({ goal: "Let Sipho lead" }, vault)).toThrow(GatewayBlocked);
    expect(() => makeStructured({ goal: "Let Team member 1 lead" }, vault)).not.toThrow();
  });
  it("requires the registration and confidentiality agreement", async () => {
    const db = await createTestDb();
    const c = await makeCoach(db, { accepted: false });
    await expect(runAi({ db, cipher: testCipher(), coachId: c.id, purpose: "briefing", instruction: "x", providerOverride: new MockProvider() }, { class: "structured_labels", payload: makeStructured({ a: 1 }, []) })).rejects.toThrow(/agreement/);
  });
  it("blocks a model that is not on the supported list", async () => {
    const { w, runId, text } = await approved();
    const { coachProfiles } = await import("@/lib/db/schema");
    await w.db.update(coachProfiles).set({ aiModel: "some-untested-model" }).where(eq(coachProfiles.userId, w.coach.id));
    await expect(runAi(ctx(w), { class: "deidentified_text", text, deidRunId: runId })).rejects.toThrow(/supported list/);
  });
  it("stops when the managed coach has no credits", async () => {
    const { w, runId, text } = await approved();
    const { coachProfiles } = await import("@/lib/db/schema");
    await w.db.update(coachProfiles).set({ creditsBalance: 0 }).where(eq(coachProfiles.userId, w.coach.id));
    await expect(runAi(ctx(w), { class: "deidentified_text", text, deidRunId: runId })).rejects.toThrow(/credits/);
  });
  it("database refuses an AI request on session text with no approved run behind it", async () => {
    const w = await world();
    const err = await w.db.insert(aiRequests).values({
      coachId: w.coach.id, purpose: "debrief", inputClass: "deidentified_text", mode: "managed", provider: "x", model: "m", inputHash: "h",
    }).then(() => null, (e) => e);
    expect(String((err as { cause?: Error }).cause?.message ?? err)).toMatch(/ai_requests_text_needs_deid_run/);
  });
  it("hash of approved text is recorded", async () => {
    const { w, runId, text } = await approved();
    const [run] = await w.db.select().from(deidRuns).where(eq(deidRuns.id, runId));
    expect(run!.outputHash).toBe(sha256Hex(text));
    expect(run!.draftEnc).toBeNull(); // the review draft (with any unreplaced words) is removed at approval
  });
});

describe("retention and deletion", () => {
  it("deleting a coachee removes everything held about them", async () => {
    const w = await world();
    await toApproval(w);
    await approveForAi(w.deps, w.coach.actor, w.sessionId, [{ segment: 2, resolution: { flagIndex: 0, action: "redact" } }]);
    const sup = await makeCoach(w.db, { role: "supervisor" });
    await w.db.insert(supervisorShares).values({ coachId: w.coach.id, supervisorId: sup.id, coacheeId: w.coacheeId, items: ["summary"], warningConfirmedAt: new Date() });
    await w.db.insert(assessmentResults).values({ coacheeId: w.coacheeId, assessmentId: "hogan-hds", pluginVersion: "1", importedBy: w.coach.id, sourceHash: "h", scores: { a: 1 }, validation: { ok: true, issues: [] } });

    const result = await deleteCoachee(w.db, w.storage, w.coach.id, w.coacheeId);
    expect(result.vault).toBe(5);
    expect(result.supervisorShares).toBe(1);
    expect(result.assessmentResults).toBe(1);
    expect(result.transcripts).toBe(1);

    expect(await w.db.select().from(vaultEntities).where(eq(vaultEntities.coacheeId, w.coacheeId))).toHaveLength(0);
    expect(await w.db.select().from(sessions).where(eq(sessions.coacheeId, w.coacheeId))).toHaveLength(0);
    expect(await w.db.select().from(transcripts)).toHaveLength(0);
    expect(await w.db.select().from(deidRuns)).toHaveLength(0);
    expect(await w.db.select().from(coachees).where(and(eq(coachees.id, w.coacheeId)))).toHaveLength(0);
  });
  it("a coach cannot delete another coach's coachee", async () => {
    const w = await world();
    const other = await makeCoach(w.db);
    await expect(deleteCoachee(w.db, w.storage, other.id, w.coacheeId)).rejects.toThrow(/not found/i);
  });
});
