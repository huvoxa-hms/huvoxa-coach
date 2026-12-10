import { and, desc, eq, gt, gte, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { rehearsals } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import type { Cipher } from "@/lib/security/crypto";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";
import { openAccess } from "@/lib/phase2/coachee-app";

/**
 * Voice rehearsal. The coachee talks to a fictional AI persona. The voice goes from their phone straight to OpenAI.
 * Our server never sees audio. It sets the scenario, hands the phone a short-lived key, and keeps only timings and,
 * if the coachee chooses, a short summary they have read and edited.
 */
export const MOODS = [
  ["supportive", "Supportive and open"],
  ["neutral", "Neutral and professional"],
  ["sceptical", "Sceptical, needs convincing"],
  ["resistant", "Resistant and defensive"],
  ["anxious", "Anxious and worried"],
] as const;
export const VOICES = ["marin", "cedar", "alloy", "coral", "sage", "verse", "ash", "ballad"] as const;
export const MAX_PER_MONTH = 20;
const OFFER_DAYS = 14;

const MOOD_TEXT: Record<string, string> = {
  supportive: "You are warm and open, but you still raise one honest concern.",
  neutral: "You are calm and professional. You listen, ask sensible questions and do not make it easy or hard.",
  sceptical: "You doubt what you are told and ask for reasons and evidence before you agree.",
  resistant: "You are defensive and push back, but you can be moved if the person is clear, fair and respectful.",
  anxious: "You are worried and a little tense. You need reassurance and clarity, and you may interrupt with concerns.",
};

/** The fixed rules the persona always follows. The coach's scenario is added below them and cannot remove them. */
export function buildInstructions(r: { personaName: string; scenario: string; mood: string }): string {
  return [
    `You are ${r.personaName}, a fictional person in a practice conversation. You are not a coach, a therapist or an assistant. Stay in the role.`,
    `The situation: ${r.scenario}`,
    MOOD_TEXT[r.mood] ?? MOOD_TEXT.neutral,
    "Speak like a real colleague: one to three short sentences at a time, then stop and let the other person answer. Never give long speeches and never lecture.",
    "Reply in the language the other person speaks. If they speak Arabic, reply in Arabic.",
    "Do not ask for real names, employers, or private details. If the other person names real people, do not repeat the names.",
    "If the other person talks about harming themselves or someone else, a medical or mental health problem, abuse, or a crisis, step out of the role at once. Say kindly that this is something to talk through with their coach or a professional, and stop the practice.",
    "If they ask whether you are real, say you are an AI playing a made-up person for practice.",
  ].join("\n");
}

export type OfferInput = { personaName: string; scenario: string; mood: string; voice: string; maxMinutes: number };

export async function offerRehearsal(db: Db, actor: Actor, coacheeId: string, input: OfferInput) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const personaName = input.personaName.trim();
  const scenario = input.scenario.trim();
  if (!/^[\p{L}][\p{L} '-]{1,24}$/u.test(personaName)) throw new Error("Give the persona a made-up first name");
  if (scenario.length < 20) throw new Error("Describe the situation in a sentence or two");
  if (scenario.length > 700) throw new Error("Keep the situation under 700 characters");
  if (!MOODS.some(([k]) => k === input.mood)) throw new Error("Choose a mood");
  if (!(VOICES as readonly string[]).includes(input.voice)) throw new Error("Choose a voice");
  const maxMinutes = Math.round(input.maxMinutes);
  if (!(maxMinutes >= 3 && maxMinutes <= 15)) throw new Error("Choose between 3 and 15 minutes");
  // One open offer at a time keeps the coachee's screen simple.
  await db.update(rehearsals).set({ status: "cancelled" }).where(and(eq(rehearsals.coacheeId, c.id), inArray(rehearsals.status, ["offered", "consented"])));
  const [row] = await db.insert(rehearsals).values({
    coacheeId: c.id, coachId: actor.userId, personaName, scenario, mood: input.mood, voice: input.voice, maxMinutes,
    expiresAt: new Date(Date.now() + OFFER_DAYS * 86_400_000),
  }).returning({ id: rehearsals.id });
  await audit(db, { actorId: actor.userId, action: "rehearsal.offered", entity: "rehearsal", entityId: row!.id, coacheeId: c.id, ip: actor.ip, meta: { maxMinutes, mood: input.mood } });
  return { id: row!.id };
}

export async function cancelRehearsal(db: Db, actor: Actor, coacheeId: string, rehearsalId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  await db.update(rehearsals).set({ status: "cancelled" }).where(and(eq(rehearsals.id, rehearsalId), eq(rehearsals.coacheeId, c.id), inArray(rehearsals.status, ["offered", "consented"])));
  await audit(db, { actorId: actor.userId, action: "rehearsal.cancelled", entity: "rehearsal", entityId: rehearsalId, coacheeId: c.id, ip: actor.ip });
}

/** The coach's list. A summary is returned only if the coachee shared it. */
export async function rehearsalsForCoach(db: Db, cipher: Cipher, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const rows = await db.select().from(rehearsals).where(eq(rehearsals.coacheeId, c.id)).orderBy(desc(rehearsals.createdAt)).limit(20);
  return rows.map((r) => ({
    id: r.id, personaName: r.personaName, scenario: r.scenario, mood: r.mood, maxMinutes: r.maxMinutes, status: r.status,
    seconds: r.seconds, at: r.endedAt ?? r.createdAt, summary: r.summarySharedAt && r.summaryEnc ? cipher.decrypt(r.summaryEnc) : null,
  }));
}

/** What the coachee sees on their app: the open offer (not yet used, not expired). Scenario text is shown to them in full. */
export async function openRehearsal(db: Db, token: string) {
  const o = await openAccess(db, token);
  if (!o) return null;
  const [r] = await db.select().from(rehearsals)
    .where(and(eq(rehearsals.coacheeId, o.coachee.id), inArray(rehearsals.status, ["offered", "consented"]), gt(rehearsals.expiresAt, new Date())))
    .orderBy(desc(rehearsals.createdAt)).limit(1);
  return r ?? null;
}

/** One rehearsal, only if it belongs to this link's coachee. */
export async function rehearsalForToken(db: Db, token: string, rehearsalId: string) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  const [r] = await db.select().from(rehearsals).where(and(eq(rehearsals.id, rehearsalId), eq(rehearsals.coacheeId, o.coachee.id))).limit(1);
  if (!r) throw new Error("Not found");
  return { r, coacheeId: o.coachee.id };
}

export async function consentRehearsal(db: Db, token: string, rehearsalId: string) {
  const { r, coacheeId } = await rehearsalForToken(db, token, rehearsalId);
  if (r.status !== "offered" || r.expiresAt < new Date()) throw new Error("This practice is no longer open");
  await db.update(rehearsals).set({ status: "consented", consentAt: new Date() }).where(eq(rehearsals.id, r.id));
  await audit(db, { actorId: `coachee:${coacheeId}`, action: "rehearsal.consented", entity: "rehearsal", entityId: r.id, coacheeId });
}

export async function declineRehearsal(db: Db, token: string, rehearsalId: string) {
  const { r, coacheeId } = await rehearsalForToken(db, token, rehearsalId);
  if (r.status !== "offered" && r.status !== "consented") return;
  await db.update(rehearsals).set({ status: "declined" }).where(eq(rehearsals.id, r.id));
  await audit(db, { actorId: `coachee:${coacheeId}`, action: "rehearsal.declined", entity: "rehearsal", entityId: r.id, coacheeId });
}

export type Minted = { value: string; expiresAt: number };
export type Mint = (cfg: { instructions: string; voice: string; model: string }) => Promise<Minted>;

export const realtimeModel = () => process.env.OPENAI_REALTIME_MODEL || "gpt-realtime-2.1-mini";

/** Asks OpenAI for a short-lived key the phone can use for one call. The real API key never leaves the server. */
export const mintOpenAiKey: Mint = async ({ instructions, voice, model }) => {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("Live voice is not switched on yet. Your coach needs to add the OpenAI key.");
  const res = await fetch("https://api.openai.com/v1/realtime/client_secrets", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ expires_after: { anchor: "created_at", seconds: 120 }, session: { type: "realtime", model, instructions, audio: { output: { voice } } } }),
  });
  if (!res.ok) throw new Error(`The voice service refused the request (${res.status})`);
  const j = (await res.json()) as { value?: string; expires_at?: number };
  if (!j.value) throw new Error("The voice service sent no key");
  return { value: j.value, expiresAt: j.expires_at ?? 0 };
};

/** Starts the one allowed call for a consented rehearsal. A second start is refused, so a link cannot be replayed for more minutes. */
export async function startRehearsal(db: Db, token: string, rehearsalId: string, mint: Mint = mintOpenAiKey) {
  const { r, coacheeId } = await rehearsalForToken(db, token, rehearsalId);
  if (r.status !== "consented" || !r.consentAt) throw new Error("Confirm the practice first");
  if (r.expiresAt < new Date()) throw new Error("This practice has expired");
  const since = new Date(Date.now() - 30 * 86_400_000);
  const used = await db.select({ id: rehearsals.id }).from(rehearsals).where(and(eq(rehearsals.coachId, r.coachId), gte(rehearsals.startedAt, since)));
  if (used.length >= MAX_PER_MONTH) throw new Error("The monthly limit of practice sessions has been reached. Ask your coach.");
  const model = realtimeModel();
  const minted = await mint({ instructions: buildInstructions(r), voice: r.voice, model });
  // Mark started only after the key exists, and only if nobody else started it in the meantime.
  const claimed = await db.update(rehearsals).set({ status: "started", startedAt: new Date() }).where(and(eq(rehearsals.id, r.id), eq(rehearsals.status, "consented"))).returning({ id: rehearsals.id });
  if (claimed.length === 0) throw new Error("This practice has already been started");
  await audit(db, { actorId: `coachee:${coacheeId}`, action: "rehearsal.started", entity: "rehearsal", entityId: r.id, coacheeId, meta: { model, maxMinutes: r.maxMinutes } });
  return { secret: minted.value, model, maxSeconds: r.maxMinutes * 60, personaName: r.personaName };
}

/** Ends the call. Seconds are clamped to the agreed length. The summary is stored only if the coachee chose to share it. */
export async function endRehearsal(db: Db, cipher: Cipher, token: string, rehearsalId: string, input: { seconds: number; summary?: string; share: boolean }) {
  const { r, coacheeId } = await rehearsalForToken(db, token, rehearsalId);
  if (r.status !== "started") throw new Error("This practice is not running");
  const seconds = Math.max(0, Math.min(Math.round(input.seconds) || 0, r.maxMinutes * 60 + 60));
  const text = (input.summary ?? "").trim().slice(0, 1200);
  const share = input.share && text.length > 0;
  await db.update(rehearsals).set({
    status: "ended", endedAt: new Date(), seconds,
    summaryEnc: share ? cipher.encrypt(text) : null, summarySharedAt: share ? new Date() : null,
  }).where(eq(rehearsals.id, r.id));
  await audit(db, { actorId: `coachee:${coacheeId}`, action: "rehearsal.ended", entity: "rehearsal", entityId: r.id, coacheeId, meta: { seconds, shared: share } });
}
