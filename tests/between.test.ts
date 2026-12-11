import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { coachProfiles, coacheeNotes, coacheeTips, consents, debriefs, pushSubscriptions, sessions } from "@/lib/db/schema";
import { MockProvider } from "@/lib/ai/provider";
import { MemoryStorage } from "@/lib/pipeline/storage";
import { MockTranscription } from "@/lib/pipeline/transcription";
import { createPairing, submitPortalConsent, mintAppAccessFromInvite } from "@/lib/phase2/consent-portal";
import { getCoacheeFeedback, saveCoacheeFeedback, addNote, coacheeHome } from "@/lib/phase2/coachee-app";
import { deleteAdvice, draftRecap, draftReflectionReply, draftTips, listAdvice, saveAdvice } from "@/lib/phase2/between";
import { voiceToNote } from "@/lib/phase2/voice";
import { savePushSubscription, sendDueReminders, type PushSender } from "@/lib/phase2/push";

async function world(consent = true) {
  const db = await createTestDb();
  const cipher = testCipher();
  const coach = await makeCoach(db);
  const coacheeId = await makeCoachee(db, cipher, coach.id);
  const { token } = await createPairing(db, coach.actor, coacheeId);
  await submitPortalConsent(db, token, { agree: true, allowSupervisorShare: true });
  const app = await mintAppAccessFromInvite(db, token);
  const [c] = await db.select().from(consents).where(eq(consents.kind, "recording"));
  if (!consent) await db.update(consents).set({ withdrawnAt: new Date() });
  const [s] = await db.insert(sessions).values({ coachId: coach.id, coacheeId, number: 1, status: "analysed", consentId: c!.id }).returning();
  await db.insert(debriefs).values({ sessionId: s!.id, summary: "Coachee A explored delegating the weekly report.", layerCoverage: {}, questionCoverage: [], missedOpportunities: [], goalQuality: {}, coachFeedback: {}, boundaryFlags: [], riskFlags: [], nextFocus: ["Transfer"], coachMetrics: {} });
  return { db, cipher, coach, coacheeId, sessionId: s!.id, app };
}
const tipsReply = JSON.stringify({ tips: [{ day: 1, text: "Before you reply in a meeting this week, pause for one breath." }, { day: 3, text: "Notice who you hand the weekly report to and say it out loud." }, { day: 2, text: "Coachee A should try this." }] });

describe("between-session tips", () => {
  it("drafts, filters labels, and shows nothing to the coachee until approved and released", async () => {
    const w = await world();
    const provider = new MockProvider(tipsReply);
    expect(await draftTips({ db: w.db, cipher: w.cipher, providerOverride: provider }, w.coach.actor, w.sessionId)).toBe(2);
    // The AI got labels only, never a real name.
    expect(provider.received[0]!.user).not.toMatch(/Thandi|Meridian|Anna/);
    const list = await listAdvice(w.db, w.cipher, w.coach.actor, w.coacheeId);
    expect(list).toHaveLength(2);
    expect((await coacheeHome(w.db, w.cipher, w.app))!.advice).toHaveLength(0);
    await saveAdvice(w.db, w.cipher, w.coach.actor, list[0]!.id, { text: list[0]!.text, approve: true });
    expect((await coacheeHome(w.db, w.cipher, w.app))!.advice.length).toBeLessThanOrEqual(1); // approved but release day not reached for day 1+
    await w.db.update(coacheeTips).set({ releaseOn: new Date(Date.now() - 1000) });
    const home = await coacheeHome(w.db, w.cipher, w.app);
    expect(home!.advice).toHaveLength(1);
    await deleteAdvice(w.db, w.coach.actor, list[1]!.id);
  });
  it("only the coach who owns the session can draft or approve", async () => {
    const w = await world();
    const other = await makeCoach(w.db);
    await expect(draftTips({ db: w.db, cipher: w.cipher, providerOverride: new MockProvider(tipsReply) }, other.actor, w.sessionId)).rejects.toThrow();
    await draftTips({ db: w.db, cipher: w.cipher, providerOverride: new MockProvider(tipsReply) }, w.coach.actor, w.sessionId);
    const [t] = await w.db.select().from(coacheeTips);
    await expect(saveAdvice(w.db, w.cipher, other.actor, t!.id, { text: "hello there", approve: true })).rejects.toThrow(/Not found/);
  });
  it("rejects malformed AI output without saving anything", async () => {
    const w = await world();
    await expect(draftTips({ db: w.db, cipher: w.cipher, providerOverride: new MockProvider("not json") }, w.coach.actor, w.sessionId)).rejects.toThrow();
    expect(await w.db.select().from(coacheeTips)).toHaveLength(0);
  });
  it("gives the credits back when the AI answer is unusable", async () => {
    const w = await world();
    const bal = async () => (await w.db.select().from(coachProfiles).where(eq(coachProfiles.userId, w.coach.id)))[0]!.creditsBalance;
    const before = await bal();
    await expect(draftTips({ db: w.db, cipher: w.cipher, providerOverride: new MockProvider("not json") }, w.coach.actor, w.sessionId)).rejects.toThrow();
    expect(await bal()).toBe(before);
  });
  it("replies to a shared reflection, hidden until approved", async () => {
    const w = await world();
    await addNote(w.db, w.cipher, w.app, { text: "I told Thandi Nkosi at Meridian Foods I would not take the task back.", kind: "note", share: false, reflection: true });
    const [n] = await w.db.select().from(coacheeNotes);
    expect(n!.kind).toBe("reflection");
    expect(n!.sharedAt).not.toBeNull();
    const provider = new MockProvider(JSON.stringify({ text: "You held back and let the team own it. Next time, say what you will check on and when." }));
    await draftReflectionReply({ db: w.db, cipher: w.cipher, providerOverride: provider }, w.coach.actor, n!.id);
    expect(provider.received[0]!.user).not.toMatch(/Thandi|Nkosi|Meridian/);
    expect((await coacheeHome(w.db, w.cipher, w.app))!.advice).toHaveLength(0);
    const [r] = await listAdvice(w.db, w.cipher, w.coach.actor, w.coacheeId);
    await saveAdvice(w.db, w.cipher, w.coach.actor, r!.id, { text: r!.text, approve: true });
    const home = await coacheeHome(w.db, w.cipher, w.app);
    expect(home!.advice[0]!.kind).toBe("reflection_reply");
  });
});

describe("voice notes", () => {
  const audio = new Uint8Array([1, 2, 3, 4]);
  const mk = (w: Awaited<ReturnType<typeof world>>, text = "I paused before replying today.") => ({ db: w.db, cipher: w.cipher, storage: new MemoryStorage(), transcriber: new MockTranscription([{ startSec: 0, text, speakerIndex: 0 }]) });
  it("turns audio into a private note and always deletes the audio", async () => {
    const w = await world();
    const deps = mk(w);
    const text = await voiceToNote(deps, w.app, { audio, mime: "audio/webm;codecs=opus", kind: "note", share: false });
    expect(text).toMatch(/paused/);
    expect(deps.storage.objects.size).toBe(0);
    const [n] = await w.db.select().from(coacheeNotes);
    expect(n!.sharedAt).toBeNull();
  });
  it("deletes the audio even when transcription fails", async () => {
    const w = await world();
    const deps = { ...mk(w), transcriber: { name: "boom", transcribe: async () => { throw new Error("down"); } } };
    await expect(voiceToNote(deps, w.app, { audio, mime: "audio/webm", kind: "note", share: false })).rejects.toThrow("down");
    expect(deps.storage.objects.size).toBe(0);
  });
  it("needs consent, a valid link, a known audio type and some speech", async () => {
    const w = await world();
    await expect(voiceToNote(mk(w), "bogus", { audio, mime: "audio/webm", kind: "note", share: false })).rejects.toThrow(/not valid/);
    await expect(voiceToNote(mk(w), w.app, { audio, mime: "video/mp4", kind: "note", share: false })).rejects.toThrow(/not supported/);
    await expect(voiceToNote(mk(w, " "), w.app, { audio, mime: "audio/webm", kind: "note", share: false })).rejects.toThrow(/hear anything/);
    await w.db.update(consents).set({ withdrawnAt: new Date() }).where(eq(consents.kind, "ai_use"));
    await expect(voiceToNote(mk(w), w.app, { audio, mime: "audio/webm", kind: "note", share: false })).rejects.toThrow(/consent/);
  });
  it("a reflection recorded by voice is shared with the coach", async () => {
    const w = await world();
    await voiceToNote(mk(w), w.app, { audio, mime: "audio/webm", kind: "reflection", share: false });
    const [n] = await w.db.select().from(coacheeNotes);
    expect(n!.kind).toBe("reflection");
    expect(n!.sharedAt).not.toBeNull();
  });
});

describe("push reminders", () => {
  const sub = { endpoint: "https://push.example.test/abc", keys: { p256dh: "k", auth: "a" } };
  it("sends one generic reminder a day, only when something is waiting", async () => {
    const w = await world();
    await savePushSubscription(w.db, w.app, sub);
    const sent: string[] = [];
    const sender: PushSender = { send: async (_s, payload) => { sent.push(payload); } };
    const now = new Date(Date.now() + 8 * 86_400_000);
    expect((await sendDueReminders(w.db, sender, now)).sent).toBe(1); // no notes for 7+ days: the note prompt fires
    expect(sent[0]).not.toMatch(/Thandi|delegat|experiment/i);
    expect((await sendDueReminders(w.db, sender, now)).sent).toBe(0); // already sent today
    expect((await sendDueReminders(w.db, sender, new Date(now.getTime() + 21 * 3_600_000))).sent).toBe(1);
  });
  it("removes subscriptions the browser has dropped, and rejects bad ones", async () => {
    const w = await world();
    await savePushSubscription(w.db, w.app, sub);
    const gone: PushSender = { send: async () => { throw Object.assign(new Error("gone"), { statusCode: 410 }); } };
    expect((await sendDueReminders(w.db, gone, new Date(Date.now() + 8 * 86_400_000))).removed).toBe(1);
    expect(await w.db.select().from(pushSubscriptions)).toHaveLength(0);
    await expect(savePushSubscription(w.db, w.app, { endpoint: "http://insecure", keys: { p256dh: "k", auth: "a" } })).rejects.toThrow(/Invalid/);
    await expect(savePushSubscription(w.db, "bogus", sub)).rejects.toThrow(/not valid/);
  });
});

describe("session recap draft", () => {
  const ok = JSON.stringify({ text: "You worked on handing the weekly report to your team. You agreed to try one hand-over before Friday and notice what happens." });
  it("saves an unapproved draft that the coachee cannot see, and sends no real names to the AI", async () => {
    const w = await world();
    const provider = new MockProvider(ok);
    await draftRecap({ db: w.db, cipher: w.cipher, providerOverride: provider }, w.coach.actor, w.sessionId);
    expect(provider.received[0]!.user).not.toMatch(/Thandi|Meridian|Anna/);
    const f = await getCoacheeFeedback(w.db, w.cipher, w.coach.actor, w.sessionId);
    expect(f).toMatchObject({ approved: false });
    expect(f!.text).toMatch(/weekly report/);
  });
  it("will not overwrite an approved recap, and rejects labels and other coaches", async () => {
    const w = await world(); const other = await makeCoach(w.db);
    await expect(draftRecap({ db: w.db, cipher: w.cipher, providerOverride: new MockProvider(ok) }, other.actor, w.sessionId)).rejects.toThrow();
    await expect(draftRecap({ db: w.db, cipher: w.cipher, providerOverride: new MockProvider(JSON.stringify({ text: "Coachee A should delegate the weekly report to the team this week." })) }, w.coach.actor, w.sessionId)).rejects.toThrow();
    await saveCoacheeFeedback(w.db, w.cipher, w.coach.actor, w.sessionId, "My own words.", true);
    await expect(draftRecap({ db: w.db, cipher: w.cipher, providerOverride: new MockProvider(ok) }, w.coach.actor, w.sessionId)).rejects.toThrow(/already approved/);
  });
});
