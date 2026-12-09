import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { jobs, user } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import { processSession, type PipelineDeps } from "@/lib/pipeline/process";

/**
 * Background work. Transcription and de-identification no longer depend on one web request staying open:
 * the recording is queued, a worker picks it up, and the coach sees progress on the session page.
 * The 24 hour audio backstop still applies to anything that fails (spec s17).
 */
export const MAX_ATTEMPTS = 3;
const STALE_MINUTES = 15;
const backoffMinutes = (attempt: number) => attempt * 2;

export async function enqueueProcessSession(db: Db, coachId: string, sessionId: string) {
  const existing = await db.select().from(jobs).where(and(eq(jobs.sessionId, sessionId), eq(jobs.kind, "process_session"), sql`${jobs.status} in ('queued','running')`)).limit(1);
  if (existing[0]) return existing[0];
  const [j] = await db.insert(jobs).values({ kind: "process_session", coachId, sessionId }).returning();
  return j!;
}

/** Puts back any job a crashed worker left running. */
export async function releaseStale(db: Db, now = new Date()) {
  const cutoff = new Date(now.getTime() - STALE_MINUTES * 60_000);
  await db.update(jobs).set({ status: "queued" }).where(and(eq(jobs.status, "running"), sql`${jobs.startedAt} < ${cutoff}`));
}

/** Claims one due job. SKIP LOCKED means two workers never take the same one. */
export async function claimNext(db: Db, now = new Date()) {
  const res = await db.execute(sql`
    update jobs set status = 'running', started_at = ${now}, attempts = attempts + 1
    where id = (
      select id from jobs where status = 'queued' and run_after <= ${now}
      order by created_at for update skip locked limit 1
    )
    returning id, kind, coach_id as "coachId", session_id as "sessionId", attempts`);
  const rows = (res as unknown as { rows?: unknown[] }).rows ?? (res as unknown as unknown[]);
  return (rows[0] as { id: string; kind: string; coachId: string; sessionId: string; attempts: number } | undefined) ?? null;
}

export async function runDueJobs(deps: PipelineDeps, limit = 3, now = new Date()) {
  await releaseStale(deps.db, now);
  const out = { ran: 0, done: 0, failed: 0, retrying: 0 };
  for (let i = 0; i < limit; i++) {
    const job = await claimNext(deps.db, now);
    if (!job) break;
    out.ran++;
    try {
      const [u] = await deps.db.select({ name: user.name }).from(user).where(eq(user.id, job.coachId)).limit(1);
      if (job.kind !== "process_session" || !job.sessionId) throw new Error(`Unknown job kind ${job.kind}`);
      await processSession(deps, job.sessionId, u?.name);
      await deps.db.update(jobs).set({ status: "done", finishedAt: new Date(), lastError: null }).where(eq(jobs.id, job.id));
      out.done++;
    } catch (e) {
      const message = (e as Error).message.slice(0, 500);
      if (job.attempts >= MAX_ATTEMPTS) {
        await deps.db.update(jobs).set({ status: "failed", finishedAt: new Date(), lastError: message }).where(eq(jobs.id, job.id));
        await audit(deps.db, { actorId: job.coachId, action: "job.failed", entity: "job", entityId: job.id, meta: { attempts: job.attempts } });
        out.failed++;
      } else {
        await deps.db.update(jobs).set({ status: "queued", lastError: message, runAfter: new Date(now.getTime() + backoffMinutes(job.attempts) * 60_000) }).where(eq(jobs.id, job.id));
        out.retrying++;
      }
    }
  }
  return out;
}

export async function latestJob(db: Db, sessionId: string) {
  const [j] = await db.select().from(jobs).where(eq(jobs.sessionId, sessionId)).orderBy(desc(jobs.createdAt)).limit(1);
  return j ?? null;
}

/** The coach asks for another try after a failure. Resets the attempts. */
export async function retryJob(db: Db, coachId: string, sessionId: string) {
  const j = await latestJob(db, sessionId);
  if (!j || j.coachId !== coachId) throw new Error("Nothing to retry");
  if (j.status !== "failed") return j;
  await db.update(jobs).set({ status: "queued", attempts: 0, runAfter: new Date(), lastError: null, finishedAt: null }).where(eq(jobs.id, j.id));
  return j;
}
