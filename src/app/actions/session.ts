"use server";
import { after } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { briefings, commitments, debriefs, missedItems, sessions } from "@/lib/db/schema";
import { requireCoach } from "@/lib/auth/session";
import { requireOwnSession } from "@/lib/security/access";
import { buildBriefing } from "@/lib/pipeline/briefing";
import { withdrawConsent } from "@/lib/pipeline/consent";
import { moveSession } from "@/lib/pipeline/session";
import { createPairing } from "@/lib/phase2/consent-portal";
import { enqueueProcessSession, retryJob, runDueJobs } from "@/lib/jobs/queue";
import { approveForAi, confirmSpeakers, finishRecording, startRecording } from "@/lib/pipeline/process";
import { redraft } from "@/lib/pipeline/review";
import { runDebrief } from "@/lib/pipeline/debrief";
import { addVaultEntity } from "@/lib/privacy/vault";
import { getCipher } from "@/lib/security/crypto";
import { getStorage } from "@/lib/pipeline/byo-storage";
import { audit } from "@/lib/security/audit";
import { db, fail, pipelineDeps, str } from "./common";
import { deidentify } from "@/lib/privacy/deidentify";
import { loadVault } from "@/lib/privacy/vault";

const page = (id: string) => `/sessions/${id}`;

/**
 * The red Record button. Picks up the coachee's next planned session (or makes a new one) and goes straight to the consent code.
 * Nothing is recorded until the coachee agrees on their own phone, so skipping the briefing changes nothing about consent.
 */
export async function quickRecordAction(coacheeId: string) {
  const { actor } = await requireCoach();
  let url: string;
  try {
    const { requireOwnCoachee } = await import("@/lib/security/access");
    await requireOwnCoachee(db(), actor, coacheeId);
    const open = await db().select().from(sessions).where(and(eq(sessions.coacheeId, coacheeId), inArray(sessions.status, ["planned", "briefed"]))).orderBy(desc(sessions.createdAt)).limit(1);
    let id = open[0]?.id;
    if (!id) {
      const all = await db().select({ n: sessions.number }).from(sessions).where(eq(sessions.coacheeId, coacheeId));
      const [n] = await db().insert(sessions).values({ coachId: actor.userId, coacheeId, number: Math.max(0, ...all.map((x) => x.n)) + 1 }).returning();
      id = n!.id;
    }
    const r = await createPairing(db(), actor, coacheeId);
    url = `${page(id)}?i=${r.inviteId}&t=${r.token}`;
  } catch (e) {
    return fail("/record", e);
  }
  redirect(url);
}

export async function buildBriefingAction(sessionId: string) {
  const { actor } = await requireCoach();
  try {
    await requireOwnSession(db(), actor, sessionId);
    await buildBriefing(db(), actor.userId, sessionId);
  } catch (e) {
    return fail(page(sessionId), e);
  }
  redirect(page(sessionId));
}

export async function saveNotesAction(sessionId: string, f: FormData) {
  const { actor } = await requireCoach();
  try {
    await requireOwnSession(db(), actor, sessionId);
    await db().update(briefings).set({ coachNotes: str(f, "notes") }).where(eq(briefings.sessionId, sessionId));
  } catch (e) {
    return fail(page(sessionId), e);
  }
  redirect(page(sessionId));
}

/** The coach may override the proposed layer. Overrides are recorded so the rules can be improved (spec s25). */
export async function setLayerAction(sessionId: string, f: FormData) {
  const { actor } = await requireCoach();
  try {
    const s = await requireOwnSession(db(), actor, sessionId);
    const layer = str(f, "layer") as "relationship" | "insight" | "change" | "transfer";
    await db().update(sessions).set({ currentLayer: layer, layerOverridden: true }).where(eq(sessions.id, sessionId));
    await audit(db(), { actorId: actor.userId, action: "layer.overridden", entity: "session", entityId: sessionId, coacheeId: s.coacheeId, meta: { layer } });
    await buildBriefing(db(), actor.userId, sessionId);
  } catch (e) {
    return fail(page(sessionId), e);
  }
  redirect(page(sessionId));
}

/**
 * Recording consent is only ever given by the coachee, on their own phone, through the QR pairing.
 * There is no coach-ticks-a-box path any more. This creates the QR for this session and comes back here.
 */
export async function startSessionPairingAction(sessionId: string) {
  const { actor } = await requireCoach();
  let r: { token: string; inviteId: string };
  try {
    const s = await requireOwnSession(db(), actor, sessionId);
    if (!["planned", "briefed"].includes(s.status)) throw new Error("This session is already past the consent step");
    r = await createPairing(db(), actor, s.coacheeId);
  } catch (e) {
    return fail(page(sessionId), e);
  }
  redirect(`${page(sessionId)}?i=${r.inviteId}&t=${r.token}`);
}

/** The coachee did not scan or declined: the session carries on with the coach's own notes and nothing is recorded. */
export async function continueWithoutRecordingAction(sessionId: string) {
  const { actor } = await requireCoach();
  try {
    const s = await requireOwnSession(db(), actor, sessionId);
    await moveSession(db(), sessionId, "notes_only");
    await audit(db(), { actorId: actor.userId, action: "session.notes_only_chosen", entity: "session", entityId: sessionId, coacheeId: s.coacheeId, ip: actor.ip });
  } catch (e) {
    return fail(page(sessionId), e);
  }
  redirect(page(sessionId));
}

export async function withdrawConsentAction(sessionId: string) {
  const { actor } = await requireCoach();
  try {
    await withdrawConsent(db(), getStorage(db(), getCipher()), actor, sessionId);
  } catch (e) {
    return fail(page(sessionId), e);
  }
  redirect(page(sessionId));
}

/** Called by the recorder in the browser. Returns the one-time upload address for the temporary audio store. */
export async function startRecordingAction(sessionId: string): Promise<{ uploadUrl?: string; error?: string }> {
  const { actor } = await requireCoach();
  try {
    return { uploadUrl: (await startRecording(pipelineDeps(), actor, sessionId)).uploadUrl };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** Called when the recorder has finished uploading. Transcribes, deletes the audio and prepares the review. */
export async function finishRecordingAction(sessionId: string, bytes: number, tags: { atSeconds: number; tag: string }[]): Promise<{ ok: boolean; error?: string }> {
  const { actor } = await requireCoach();
  try {
    const deps = pipelineDeps();
    await finishRecording(deps, actor, sessionId, bytes, tags);
    await enqueueProcessSession(deps.db, actor.userId, sessionId);
    // Start working straight away, after the response is sent. The scheduled worker picks up anything left over.
    after(async () => { await runDueJobs(pipelineDeps(), 1); });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function confirmSpeakersAction(sessionId: string, f: FormData) {
  const { actor } = await requireCoach();
  try {
    const labels: Record<number, "coach" | "coachee"> = {};
    const voices: Record<number, "coach" | "coachee"> = {};
    for (const [k, v] of f.entries()) {
      const m = /^speaker_(\d+)$/.exec(k);
      if (m && (v === "coach" || v === "coachee")) labels[Number(m[1])] = v;
      const vm = /^voice_(\d+)$/.exec(k);
      if (vm && (v === "coach" || v === "coachee")) voices[Number(vm[1])] = v;
    }
    await confirmSpeakers(pipelineDeps(), actor, sessionId, labels, voices);
  } catch (e) {
    return fail(page(sessionId), e);
  }
  redirect(page(sessionId));
}

/** Adds a name the app did not know, then rebuilds the review so it is replaced everywhere. */
export async function addNameDuringReviewAction(sessionId: string, f: FormData) {
  const { actor } = await requireCoach();
  try {
    const s = await requireOwnSession(db(), actor, sessionId);
    const value = str(f, "value");
    if (!value) throw new Error("Enter the name to replace");
    await addVaultEntity(db(), getCipher(), s.coacheeId, { kind: str(f, "kind") as "person", value });
    await redraft(pipelineDeps(), actor, sessionId);
  } catch (e) {
    return fail(page(sessionId), e);
  }
  redirect(page(sessionId));
}

export async function approveAndAnalyseAction(sessionId: string, f: FormData) {
  const { actor } = await requireCoach();
  try {
    const resolutions: { segment: number; resolution: { flagIndex: number; action: "safe" | "redact" } }[] = [];
    for (const [k, v] of f.entries()) {
      const m = /^flag_(\d+)_(\d+)$/.exec(k);
      if (m && (v === "safe" || v === "redact")) resolutions.push({ segment: Number(m[1]), resolution: { flagIndex: Number(m[2]), action: v } });
    }
    const deps = pipelineDeps();
    await approveForAi(deps, actor, sessionId, resolutions);
    await runDebrief({ db: deps.db, cipher: deps.cipher }, actor, sessionId);
  } catch (e) {
    return fail(page(sessionId), e);
  }
  redirect(page(sessionId));
}

export async function retryProcessingAction(sessionId: string) {
  const { actor } = await requireCoach();
  try {
    await requireOwnSession(db(), actor, sessionId);
    await retryJob(db(), actor.userId, sessionId);
    after(async () => { await runDueJobs(pipelineDeps(), 1); });
  } catch (e) {
    return fail(page(sessionId), e);
  }
  redirect(page(sessionId));
}

/**
 * Notes-only session: no recording, no AI. The coach writes what happened in five short boxes, known names are replaced
 * with labels, and the result is saved as the session's debrief so the next briefing, the review and the progress view work as usual.
 */
export async function saveNotesDebriefAction(sessionId: string, formData: FormData) {
  const { actor } = await requireCoach();
  try {
    const s = await requireOwnSession(db(), actor, sessionId);
    if (s.status !== "notes_only") throw new Error("This session is not in notes-only mode");
    const [already] = await db().select({ id: debriefs.id }).from(debriefs).where(eq(debriefs.sessionId, sessionId)).limit(1);
    if (already) throw new Error("Your notes for this session are already saved");
    const vault = await loadVault(db(), getCipher(), s.coacheeId);
    const clean = (k: string, max = 900) => deidentify(str(formData, k).slice(0, max), vault).text.trim();
    const covered = clean("covered"), moment = clean("moment"), worked = clean("worked"), improve = clean("improve"), open = clean("open", 400);
    if (covered.length < 5) throw new Error("Write a line on what the session covered");
    const action = clean("action", 300), trigger = clean("trigger", 200), fallback = clean("fallback", 200);
    await db().insert(debriefs).values({
      sessionId, summary: covered, layerCoverage: {}, questionCoverage: [], missedOpportunities: moment ? [{ quote: moment, why: "Noted by the coach during the session.", suggested_question: "", verified: false }] : [],
      goalQuality: {}, coachFeedback: { went_well: worked ? [worked] : [], improve: improve ? [improve] : [] }, boundaryFlags: [], riskFlags: [], nextFocus: open ? [open] : [], coachMetrics: {}, model: "coach-notes",
    });
    if (action) await db().insert(commitments).values({ coacheeId: s.coacheeId, sessionId, trigger: trigger || "Before the next session", action, fallback: fallback || null });
    if (open) await db().insert(missedItems).values({ coacheeId: s.coacheeId, sourceSessionId: sessionId, kind: "other", text: open });
    // The session stays "notes_only": the database only allows "analysed" after recorded consent, and nothing was recorded.
    await audit(db(), { actorId: actor.userId, action: "session.notes_debrief_saved", entity: "session", entityId: sessionId, coacheeId: s.coacheeId, ip: actor.ip });
  } catch (e) {
    return fail(page(sessionId), e);
  }
  redirect(page(sessionId));
}

/** The coach's correction: an interpretation that does not fit is removed from the debrief and stays removed. */
export async function dismissMomentAction(sessionId: string, index: number) {
  const { actor } = await requireCoach();
  try {
    await requireOwnSession(db(), actor, sessionId);
    const [d] = await db().select().from(debriefs).where(eq(debriefs.sessionId, sessionId)).limit(1);
    if (!d) throw new Error("No debrief found");
    const list = (d.missedOpportunities as Record<string, unknown>[]).map((m, i) => (i === index ? { ...m, dismissed: true } : m));
    await db().update(debriefs).set({ missedOpportunities: list }).where(eq(debriefs.sessionId, sessionId));
    await audit(db(), { actorId: actor.userId, action: "debrief.moment_dismissed", entity: "session", entityId: sessionId, ip: actor.ip });
  } catch (e) {
    return fail(page(sessionId), e);
  }
  redirect(page(sessionId));
}
