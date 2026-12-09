import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { commitments } from "@/lib/db/schema";
import { createPairing, markInviteOpened, mintAppAccessFromInvite, pairingStatus, submitPortalConsent, withdrawPortalConsent } from "@/lib/phase2/consent-portal";
import { buildNudges, checkIn, coacheeHome, openAccess } from "@/lib/phase2/coachee-app";
import { qrArtSvg } from "@/lib/qr/art";

async function world() {
  const db = await createTestDb();
  const cipher = testCipher();
  const coach = await makeCoach(db);
  const coacheeId = await makeCoachee(db, cipher, coach.id);
  return { db, cipher, coach, coacheeId };
}

describe("QR pairing", () => {
  it("moves from waiting to scanned to consented, and only for the coach who made it", async () => {
    const w = await world();
    const other = await makeCoach(w.db);
    const { token, inviteId } = await createPairing(w.db, w.coach.actor, w.coacheeId);
    expect(await pairingStatus(w.db, w.coach.actor, inviteId)).toBe("waiting");
    await expect(pairingStatus(w.db, other.actor, inviteId)).rejects.toThrow(/not found/);
    await markInviteOpened(w.db, token);
    expect(await pairingStatus(w.db, w.coach.actor, inviteId)).toBe("scanned");
    await submitPortalConsent(w.db, token, { agree: true, allowSupervisorShare: true });
    expect(await pairingStatus(w.db, w.coach.actor, inviteId)).toBe("consented");
    await withdrawPortalConsent(w.db, token, { requestDeletion: false });
    expect(await pairingStatus(w.db, w.coach.actor, inviteId)).toBe("scanned");
  });
  it("opens the coachee app only after consent", async () => {
    const w = await world();
    const { token } = await createPairing(w.db, w.coach.actor, w.coacheeId);
    await expect(mintAppAccessFromInvite(w.db, token)).rejects.toThrow(/consent first/i);
    await submitPortalConsent(w.db, token, { agree: true, allowSupervisorShare: false });
    const app = await mintAppAccessFromInvite(w.db, token);
    expect((await openAccess(w.db, app))?.coachee.id).toBe(w.coacheeId);
    await expect(mintAppAccessFromInvite(w.db, "bogus-token")).rejects.toThrow(/expired/);
  });
  it("draws a QR as an SVG with a centre mark", () => {
    const svg = qrArtSvg("https://coach.huvoxa.io/consent/abc");
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("<circle");
    expect(svg).toContain(">H</text>");
  });
});

describe("between-session check-ins and nudges", () => {
  it("records a check-in and shows it in the coachee's home, and the briefing", async () => {
    const w = await world();
    const { token } = await createPairing(w.db, w.coach.actor, w.coacheeId);
    await submitPortalConsent(w.db, token, { agree: true, allowSupervisorShare: true });
    const app = await mintAppAccessFromInvite(w.db, token);
    const [c] = await w.db.insert(commitments).values({ coacheeId: w.coacheeId, trigger: "a meeting runs over", action: "name the decision still needed" }).returning();
    await checkIn(w.db, app, c!.id, "hard");
    const home = await coacheeHome(w.db, w.cipher, app);
    expect(home!.experiments[0]!.lastCheckin).toBe("hard");
    await expect(checkIn(w.db, app, c!.id, "great")).rejects.toThrow(/how it went/);
    await expect(checkIn(w.db, "bogus", c!.id, "tried")).rejects.toThrow(/not valid/);
  });
  it("cannot check in on another coachee's experiment", async () => {
    const w = await world();
    const other = await makeCoachee(w.db, w.cipher, w.coach.id, "Coachee B");
    const { token } = await createPairing(w.db, w.coach.actor, w.coacheeId);
    await submitPortalConsent(w.db, token, { agree: true, allowSupervisorShare: true });
    const app = await mintAppAccessFromInvite(w.db, token);
    const [c] = await w.db.insert(commitments).values({ coacheeId: other, trigger: "t", action: "a" }).returning();
    await expect(checkIn(w.db, app, c!.id, "tried")).rejects.toThrow(/not found/);
  });
  it("nudges follow simple rules", () => {
    const now = new Date("2026-12-10T09:00:00Z");
    const old = new Date("2026-12-01T09:00:00Z");
    const fresh = new Date("2026-12-09T09:00:00Z");
    const n = buildNudges({ now, experiments: [{ id: "1", action: "pause before replying", status: "open", createdAt: old, lastCheckin: null }, { id: "2", action: "new one", status: "open", createdAt: fresh, lastCheckin: null }, { id: "3", action: "done", status: "kept", createdAt: old, lastCheckin: null }], topicsSinceLastFeedback: 0, lastNoteAt: fresh, hasFeedback: true });
    expect(n.map((x) => x.id)).toEqual(["c-1", "topic"]);
    expect(buildNudges({ now, experiments: [], topicsSinceLastFeedback: 2, lastNoteAt: null, hasFeedback: true }).map((x) => x.id)).toEqual(["note"]);
  });
});
