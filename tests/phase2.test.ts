import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { coachees, coachProfiles, consents, commitments, debriefs, sessions, supervisorShares, user } from "@/lib/db/schema";
import { MemoryStorage } from "@/lib/pipeline/storage";
import { MockTranscription } from "@/lib/pipeline/transcription";
import { startRecording, type PipelineDeps } from "@/lib/pipeline/process";
import { buildBriefing } from "@/lib/pipeline/briefing";
import { createConsentInvite, portalState, submitPortalConsent, usePortalConsent, withdrawPortalConsent } from "@/lib/phase2/consent-portal";
import { shareExtracts } from "@/lib/phase2/supervision";
import { transcripts } from "@/lib/db/schema";
import { acceptSupervisorInvite, hasLiveSupervisorInvite, inviteSupervisor, revokeShare, revokeSupervisor, shareWithSupervisor, sharedView, sharesForSupervisor, supervisionPack } from "@/lib/phase2/supervision";
import { AccessDenied, requireShare } from "@/lib/security/access";

async function world() {
  const db = await createTestDb();
  const cipher = testCipher();
  const coach = await makeCoach(db);
  const coacheeId = await makeCoachee(db, cipher, coach.id);
  const [s] = await db.insert(sessions).values({ coachId: coach.id, coacheeId, number: 1 }).returning();
  const deps: PipelineDeps = { db, cipher, storage: new MemoryStorage(), transcriber: new MockTranscription([]) };
  return { db, deps, coach, coacheeId, sessionId: s!.id };
}

async function addSupervisor(w: Awaited<ReturnType<typeof world>>, email = "sup@example.test") {
  const { link } = await inviteSupervisor(w.db, w.coach.actor, email, "https://x.test");
  const token = new URL(link).searchParams.get("token")!;
  const [u] = await w.db.insert(user).values({ id: `sup-${email}`, name: "Sup", email }).returning();
  await acceptSupervisorInvite(w.db, u!.id, token, true);
  const [inv] = await (await import("@/lib/phase2/supervision")).listSupervisors(w.db, w.coach.actor);
  return { userId: u!.id, inviteId: inv!.id, actor: { userId: u!.id, role: "supervisor" as const } };
}

async function finishedDebrief(w: Awaited<ReturnType<typeof world>>) {
  const [c] = await w.db.insert(consents).values({ coacheeId: w.coacheeId, coachId: w.coach.id, sessionId: w.sessionId, kind: "recording", formVersion: "t", textHash: "t" }).returning();
  await w.db.update(sessions).set({ status: "analysed", consentId: c!.id }).where(eq(sessions.id, w.sessionId));
  await w.db.insert(debriefs).values({
    sessionId: w.sessionId, summary: "Coachee A discussed delegating.", layerCoverage: { relationship: 20, insight: 30, change: 40, transfer: 10 },
    questionCoverage: [], missedOpportunities: [], goalQuality: {}, coachFeedback: { went_well: ["Good pace"], improve: ["Fewer closed questions"] },
    boundaryFlags: [{ quote: "I cannot cope at home", note: "Personal territory", suggested_step: "refer" }],
    riskFlags: [{ quote: "SECRET RISK", note: "x", verified: true }], nextFocus: ["Transfer"],
    coachMetrics: { questions: 5, coachTalkPct: 45, openPct: 40 },
  });
  await w.db.insert(commitments).values({ coacheeId: w.coacheeId, sessionId: w.sessionId, trigger: "a deadline slips", action: "ask the team first" });
}

describe("coachee consent portal", () => {
  it("lets the coachee give consent through a one-time link, and the coach starts on it", async () => {
    const w = await world();
    const { token } = await createConsentInvite(w.db, w.coach.actor, w.coacheeId);
    expect((await portalState(w.db, token))!.recording).toBe(false);
    await submitPortalConsent(w.db, token, { agree: true, allowSupervisorShare: true });
    const st = (await portalState(w.db, token))!;
    expect(st.recording && st.aiUse).toBe(true);
    await buildBriefing(w.db, w.coach.id, w.sessionId);
    await usePortalConsent(w.db, w.coach.actor, w.sessionId);
    const r = await startRecording(w.deps, w.coach.actor, w.sessionId);
    expect(r.uploadUrl).toBeTruthy();
  });

  it("refuses to record once the coachee has withdrawn, even after the session was set up", async () => {
    const w = await world();
    const { token } = await createConsentInvite(w.db, w.coach.actor, w.coacheeId);
    await submitPortalConsent(w.db, token, { agree: true, allowSupervisorShare: true });
    await buildBriefing(w.db, w.coach.id, w.sessionId);
    await usePortalConsent(w.db, w.coach.actor, w.sessionId);
    await withdrawPortalConsent(w.db, token, { requestDeletion: true });
    await expect(startRecording(w.deps, w.coach.actor, w.sessionId)).rejects.toThrow(/withdrawn/);
    const [c] = await w.db.select().from(coachees).where(eq(coachees.id, w.coacheeId));
    expect(c!.deletionRequestedAt).not.toBeNull();
  });

  it("needs an explicit agreement, rejects unknown tokens and expired links", async () => {
    const w = await world();
    const { token } = await createConsentInvite(w.db, w.coach.actor, w.coacheeId);
    await expect(submitPortalConsent(w.db, token, { agree: false, allowSupervisorShare: true })).rejects.toThrow();
    expect(await portalState(w.db, "not-a-token")).toBeNull();
    const { consentInvites } = await import("@/lib/db/schema");
    await w.db.update(consentInvites).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await portalState(w.db, token)).toBeNull();
  });

  it("cannot create a link for another coach's coachee", async () => {
    const w = await world();
    const other = await makeCoach(w.db);
    await expect(createConsentInvite(w.db, other.actor, w.coacheeId)).rejects.toThrow(AccessDenied);
  });
});

describe("supervisor role", () => {
  it("lets an invited email sign up and accept, but not a coach account", async () => {
    const w = await world();
    await inviteSupervisor(w.db, w.coach.actor, "New@Example.test", "https://x.test");
    expect(await hasLiveSupervisorInvite(w.db, "new@example.test")).toBe(true);
    expect(await hasLiveSupervisorInvite(w.db, "other@example.test")).toBe(false);
    const { link } = await inviteSupervisor(w.db, w.coach.actor, "x@example.test", "https://x.test");
    const token = new URL(link).searchParams.get("token")!;
    const c2 = await makeCoach(w.db);
    await w.db.update(user).set({ email: "x@example.test" }).where(eq(user.id, c2.id));
    await expect(acceptSupervisorInvite(w.db, c2.id, token, true)).rejects.toThrow(/coach account/);
    await expect(acceptSupervisorInvite(w.db, c2.id, token, false)).rejects.toThrow(/Agree/);
  });

  it("shares only the chosen items, never risk flags or quotes, and warns before sharing", async () => {
    const w = await world();
    await finishedDebrief(w);
    const sup = await addSupervisor(w);
    await expect(shareWithSupervisor(w.db, w.coach.actor, { inviteId: sup.inviteId, sessionId: w.sessionId, items: ["summary"], warningConfirmed: false })).rejects.toThrow(/consent/);
    await expect(shareWithSupervisor(w.db, w.coach.actor, { inviteId: sup.inviteId, sessionId: w.sessionId, items: [], warningConfirmed: true })).rejects.toThrow(/at least one/);
    const sh = await shareWithSupervisor(w.db, w.coach.actor, { inviteId: sup.inviteId, sessionId: w.sessionId, items: ["summary", "boundary_flags", "commitments"], warningConfirmed: true });
    const v = await sharedView(w.db, sup.actor, sh.id);
    expect(Object.keys(v.items).sort()).toEqual(["boundary_flags", "commitments", "summary"]);
    const text = JSON.stringify(v);
    expect(text).not.toContain("SECRET RISK");
    expect(text).not.toContain("I cannot cope at home"); // quotes stay with the coach
    expect(text).not.toContain("coach_feedback");
    expect((await sharesForSupervisor(w.db, sup.actor)).length).toBe(1);
  });

  it("shares only the extracts the coach picked, and refuses text with a real name in it", async () => {
    const w = await world();
    await finishedDebrief(w);
    const sup = await addSupervisor(w);
    await w.db.insert(transcripts).values({ sessionId: w.sessionId, segments: [
      { speaker: "coach", startSec: 5, text: "What would a good outcome look like?" },
      { speaker: "coachee", startSec: 12, text: "I keep rescuing my team." },
      { speaker: "coachee", startSec: 40, text: "Thandi Nkosi said it first." },
    ] }).onConflictDoUpdate({ target: transcripts.sessionId, set: { segments: [
      { speaker: "coach", startSec: 5, text: "What would a good outcome look like?" },
      { speaker: "coachee", startSec: 12, text: "I keep rescuing my team." },
      { speaker: "coachee", startSec: 40, text: "Thandi Nkosi said it first." },
    ] } });
    const base = { inviteId: sup.inviteId, sessionId: w.sessionId, withDebrief: false, warningConfirmed: true };
    await expect(shareExtracts(w.db, w.deps.cipher, w.coach.actor, { ...base, indexes: [0, 2] })).rejects.toThrow(/real name/);
    await expect(shareExtracts(w.db, w.deps.cipher, w.coach.actor, { ...base, indexes: [] })).rejects.toThrow(/at least one/);
    await expect(shareExtracts(w.db, w.deps.cipher, w.coach.actor, { ...base, indexes: [0], warningConfirmed: false })).rejects.toThrow(/consent/);
    const sh = await shareExtracts(w.db, w.deps.cipher, w.coach.actor, { ...base, indexes: [1] });
    const v = await sharedView(w.db, sup.actor, sh.id);
    expect(v.extracts.map((x) => x.text)).toEqual(["I keep rescuing my team."]);
    expect(JSON.stringify(v)).not.toContain("Thandi");
  });

  it("stops everything when the coachee says no, or the coach withdraws", async () => {
    const w = await world();
    await finishedDebrief(w);
    const sup = await addSupervisor(w);
    const sh = await shareWithSupervisor(w.db, w.coach.actor, { inviteId: sup.inviteId, sessionId: w.sessionId, items: ["summary"], warningConfirmed: true });
    const { token } = await createConsentInvite(w.db, w.coach.actor, w.coacheeId);
    await submitPortalConsent(w.db, token, { agree: true, allowSupervisorShare: false });
    await expect(sharedView(w.db, sup.actor, sh.id)).rejects.toThrow(AccessDenied);
    await expect(shareWithSupervisor(w.db, w.coach.actor, { inviteId: sup.inviteId, sessionId: w.sessionId, items: ["summary"], warningConfirmed: true })).rejects.toThrow(/said no/);

    const w2 = await world();
    await finishedDebrief(w2);
    const s2 = await addSupervisor(w2);
    const sh2 = await shareWithSupervisor(w2.db, w2.coach.actor, { inviteId: s2.inviteId, sessionId: w2.sessionId, items: ["summary"], warningConfirmed: true });
    await revokeShare(w2.db, w2.coach.actor, sh2.id);
    await expect(requireShare(w2.db, s2.actor, sh2.id)).rejects.toThrow(AccessDenied);
    const sh3 = await shareWithSupervisor(w2.db, w2.coach.actor, { inviteId: s2.inviteId, sessionId: w2.sessionId, items: ["summary"], warningConfirmed: true });
    await revokeSupervisor(w2.db, w2.coach.actor, s2.inviteId);
    await expect(requireShare(w2.db, s2.actor, sh3.id)).rejects.toThrow(AccessDenied);
    expect((await w2.db.select().from(supervisorShares)).every((x) => x.revokedAt)).toBe(true);
  });

  it("keeps supervisors out of coach data and other supervisors out of shares", async () => {
    const w = await world();
    await finishedDebrief(w);
    const sup = await addSupervisor(w);
    const other = await addSupervisor(w, "other@example.test");
    const sh = await shareWithSupervisor(w.db, w.coach.actor, { inviteId: sup.inviteId, sessionId: w.sessionId, items: ["summary"], warningConfirmed: true });
    await expect(sharedView(w.db, other.actor, sh.id)).rejects.toThrow(AccessDenied);
    const { requireOwnCoachee } = await import("@/lib/security/access");
    await expect(requireOwnCoachee(w.db, sup.actor, w.coacheeId)).rejects.toThrow(AccessDenied);
    const profile = await w.db.select().from(coachProfiles).where(eq(coachProfiles.userId, sup.userId));
    expect(profile[0]!.role).toBe("supervisor");
  });

  it("cannot share a session that is not the coach's own, or not finished", async () => {
    const w = await world();
    const sup = await addSupervisor(w);
    await expect(shareWithSupervisor(w.db, w.coach.actor, { inviteId: sup.inviteId, sessionId: w.sessionId, items: ["summary"], warningConfirmed: true })).rejects.toThrow(/finished/);
    const other = await makeCoach(w.db);
    await expect(shareWithSupervisor(w.db, other.actor, { inviteId: sup.inviteId, sessionId: w.sessionId, items: ["summary"], warningConfirmed: true })).rejects.toThrow();
  });

  it("builds a supervision pack from the coach's own debriefs", async () => {
    const w = await world();
    await finishedDebrief(w);
    const pack = await supervisionPack(w.db, w.coach.actor);
    expect(pack.sessions).toBe(1);
    expect(pack.averages.coachTalkPct).toBe(45);
    expect(pack.boundary.refer).toBe(1);
    expect(pack.questionsToExplore.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(pack)).not.toContain("SECRET RISK");
  });
});
