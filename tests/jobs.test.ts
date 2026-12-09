import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { jobs, sessions } from "@/lib/db/schema";
import { MemoryStorage } from "@/lib/pipeline/storage";
import { MockTranscription } from "@/lib/pipeline/transcription";
import { finishRecording, startRecording, type PipelineDeps } from "@/lib/pipeline/process";
import { grantRecordingConsent } from "@/lib/pipeline/consent";
import { buildBriefing } from "@/lib/pipeline/briefing";
import { enqueueProcessSession, latestJob, releaseStale, retryJob, runDueJobs } from "@/lib/jobs/queue";

async function world(transcriber?: PipelineDeps["transcriber"]) {
  const db = await createTestDb();
  const cipher = testCipher();
  const coach = await makeCoach(db);
  const coacheeId = await makeCoachee(db, cipher, coach.id);
  const [s] = await db.insert(sessions).values({ coachId: coach.id, coacheeId, number: 1 }).returning();
  const deps: PipelineDeps = {
    db, cipher, storage: new MemoryStorage(),
    transcriber: transcriber ?? new MockTranscription([
      { startSec: 0, text: "How did it go?", speakerIndex: 0, coachSimilarity: 0.9 },
      { startSec: 5, text: "Badly, Thandi was upset.", speakerIndex: 1, coachSimilarity: 0.1 },
    ]),
  };
  await buildBriefing(db, coach.id, s!.id);
  await grantRecordingConsent(db, coach.actor, s!.id);
  await startRecording(deps, coach.actor, s!.id);
  await finishRecording(deps, coach.actor, s!.id, 100);
  return { db, deps, coach, sessionId: s!.id };
}

describe("background jobs", () => {
  it("processes a queued recording and marks the job done", async () => {
    const w = await world();
    await enqueueProcessSession(w.db, w.coach.id, w.sessionId);
    const r = await runDueJobs(w.deps);
    expect(r).toMatchObject({ ran: 1, done: 1 });
    const [s] = await w.db.select().from(sessions).where(eq(sessions.id, w.sessionId));
    expect(s!.status).toBe("awaiting_approval");
    expect((await latestJob(w.db, w.sessionId))!.status).toBe("done");
  });

  it("does not queue the same session twice", async () => {
    const w = await world();
    const a = await enqueueProcessSession(w.db, w.coach.id, w.sessionId);
    const b = await enqueueProcessSession(w.db, w.coach.id, w.sessionId);
    expect(b.id).toBe(a.id);
    expect(await w.db.select().from(jobs)).toHaveLength(1);
  });

  it("retries with a delay and fails after three attempts, leaving the audio to the 24 hour sweep", async () => {
    const w = await world({ name: "broken", transcribe: async () => { throw new Error("provider down"); } });
    await enqueueProcessSession(w.db, w.coach.id, w.sessionId);
    let now = new Date();
    expect(await runDueJobs(w.deps, 3, now)).toMatchObject({ retrying: 1 });
    expect(await runDueJobs(w.deps, 3, now)).toMatchObject({ ran: 0 }); // not due yet
    now = new Date(now.getTime() + 10 * 60_000);
    expect(await runDueJobs(w.deps, 3, now)).toMatchObject({ retrying: 1 });
    now = new Date(now.getTime() + 10 * 60_000);
    expect(await runDueJobs(w.deps, 3, now)).toMatchObject({ failed: 1 });
    const j = (await latestJob(w.db, w.sessionId))!;
    expect(j.status).toBe("failed");
    expect(j.lastError).toContain("provider down");
    expect((w.deps.storage as MemoryStorage).objects.size).toBe(1);
  });

  it("lets the coach retry a failed job, and only their own", async () => {
    const w = await world({ name: "broken", transcribe: async () => { throw new Error("x"); } });
    await enqueueProcessSession(w.db, w.coach.id, w.sessionId);
    let now = new Date();
    for (let i = 0; i < 3; i++) { await runDueJobs(w.deps, 1, now); now = new Date(now.getTime() + 10 * 60_000); }
    const other = await makeCoach(w.db);
    await expect(retryJob(w.db, other.id, w.sessionId)).rejects.toThrow();
    await retryJob(w.db, w.coach.id, w.sessionId);
    expect((await latestJob(w.db, w.sessionId))!.status).toBe("queued");
  });

  it("puts back a job a crashed worker left running", async () => {
    const w = await world();
    const j = await enqueueProcessSession(w.db, w.coach.id, w.sessionId);
    await w.db.update(jobs).set({ status: "running", startedAt: new Date(Date.now() - 60 * 60_000) }).where(eq(jobs.id, j.id));
    await releaseStale(w.db);
    expect((await latestJob(w.db, w.sessionId))!.status).toBe("queued");
  });
});
