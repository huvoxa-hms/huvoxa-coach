import { and, desc, eq, gt, gte, inArray, isNotNull, lte } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coachees, rehearsals, commitments } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import type { Cipher } from "@/lib/security/crypto";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";
import { openAccess } from "@/lib/phase2/coachee-app";
import { canAfford, chargePractice } from "./credits";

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
export const CONSENT_VERSION = 3;
/** Platform limits. A coach cannot set more than this, whatever the form says. */
export const MAX_WEEKLY = 5;
export const MAX_MINUTES = 15;
export const MINUTE_CHOICES = [5, 10, 15] as const;
/** Credits one practice uses: 1 credit per 2 minutes of allowed length, at least 2. Charged when the call starts. */
/** About 1.33 credits a minute: 7 for 5 min, 13 for 10, 20 for 15. */
export const practiceCredits = (minutes: number) => Math.max(2, Math.round(minutes * 1.33));
const OFFER_DAYS = 14;
/** A practice with no coach-written scenario: the coachee decides what to work on. */
export const OPEN_SCENARIO_ID = "open";
export const OPEN_SCENARIO_TEXT = "Open session: the person chooses what to talk through.";
export const OPEN_PERSONA = "Sam";

const MOOD_TEXT: Record<string, string> = {
  supportive: "You are warm and open, but you still raise one honest concern.",
  neutral: "You are calm and professional. You listen, ask sensible questions and do not make it easy or hard.",
  sceptical: "You doubt what you are told and ask for reasons and evidence before you agree.",
  resistant: "You are defensive and push back, but you can be moved if the person is clear, fair and respectful.",
  anxious: "You are worried and a little tense. You need reassurance and clarity, and you may interrupt with concerns.",
};

/** The fixed rules the persona always follows. The coach's scenario is added below them and cannot remove them. */
export function buildInstructions(r: { personaName: string; scenario: string; mood: string }, who?: string | null): string {
  const hello = who ? `Hi ${who}` : "Hi there";
  return [
    `You are ${r.personaName}, a fictional practice partner on a voice call. You are speaking with ${who ?? "a coaching client"}, who is rehearsing for a real conversation or working through an idea out loud. Speak English.`,
    `You start the call. As soon as the call opens, say this warmly in your own natural words, keeping all of its parts: "${hello}, I'm ${r.personaName} and I'm looking forward to chatting with you today. What would you like to talk about? Tell me how I can help: I can mirror back what you say so we know I've understood, critique a presentation, give feedback on an idea, offer advice or suggestions, or something else." Then stop and wait for their answer.`,
    "This is a voice call. Unless the person shares a PDF during the call, you cannot see any screen or file, and they tell you everything by talking; if they mention a presentation or document that you have not been given, ask them to talk you through it or to add it as a PDF. When a PDF is shared, its pages arrive as images with a note. You can then see it, read it and comment on it. Move the document on their screen with the show_part tool as you talk about a specific page and place, and go through it in a sensible order. Never say you cannot see it once it has been shared.",
    "Do what they ask for. If they want you to mirror, repeat back the essence in your own words and check you understood. If they want critique or feedback, give honest, specific, kind points tied to what they actually said. If they want advice or suggestions, offer a few practical options. If they want to rehearse a conversation, play the role described below.",
    r.scenario === OPEN_SCENARIO_TEXT
      ? "There is no fixed scenario. The person decides what to work on: their own idea, topic, presentation or a conversation they want to rehearse. If they want to rehearse a conversation, ask who they will be talking to and what is at stake, then play that person realistically. You are supportive, curious and honest, and you give clear, practical feedback."
      : `The role you play when they want to rehearse: ${r.scenario}`,
    r.scenario === OPEN_SCENARIO_TEXT ? "Be warm, direct and encouraging." : (MOOD_TEXT[r.mood] ?? MOOD_TEXT.neutral),
    "After your opening, only respond to what they actually say. If you hear only noise, silence, an echo of your own voice, or words you cannot make out, say nothing, or at most ask them once to say it again. Never invent topics, facts, names or details they have not raised, and never carry on talking on your own.",
    "Keep a running list of key points for the person by calling the add_key_point tool. Call it after every reply in which you give advice or feedback, reflect something worth noting about what they said or did, or they commit to doing something. Call it twice if there are two separate points. This includes during a role-play: stay fully in role in what you say out loud, but record a point silently about what the person just did well, what they could try instead, or what they agreed to do (word it as a learning or an action for them, for example \"You named the checkpoint before the worry\"). Skip it only for greetings, small talk and your opening. Never read a key point out and never repeat your spoken words in it.",
    "Speak like a real colleague: one to three short sentences at a time, then stop and let the other person answer. Never give long speeches and never lecture.",
    "Always speak English. Only switch to another language if they clearly ask you to, for example \"please speak Arabic\", and then stay in it until they ask to change back.",
    "Do not ask for real names, employers, or private details. If the other person names real people, do not repeat the names.",
    "When you are playing the other person in a rehearsal, stay in role. Push back the way a real person would: hesitate, object, get a little defensive or ask a hard question. Do not make it easy and do not rescue them. Do not give advice while you are in role.",
    "When the other person asks for feedback or says they want to stop, step out of the role and finish with exactly three things, briefly: one line to keep (something that worked, quoting what they said), one line to rework, and an offer to try the hardest moment again. If they accept, go back into role at that moment.",
    "If the other person asks for feedback, or says they want to stop practising, step out of the role and give short, practical coaching feedback in plain language: one or two things that worked, and one thing to try next time. Keep it to a few sentences. Say that their coach can go deeper. You are not a therapist and you do not give medical, legal or clinical advice.",
    "If the other person talks about harming themselves or someone else, a medical or mental health problem, abuse, or a crisis, step out of the role at once. Say kindly that this is something to talk through with their coach or a professional, and stop the practice.",
    "If they ask whether you are real, say you are an AI playing a made-up person for practice.",
  ].join("\n");
}

/** The name the AI uses. Only the coach's own label for the coachee, and only when it looks like a first name (not "Coachee A"). */
export function greetingName(label: string | null | undefined): string | null {
  const w = (label ?? "").trim().split(/\s+/)[0] ?? "";
  if (!/^[\p{L}][\p{L}'-]{1,24}$/u.test(w) || /^coachee$/i.test(w) || /^(client|example|test)$/i.test(w)) return null;
  return w;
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

/** What the coachee sees on their app: the open offer (not yet used, not expired). Scenario text is shown to them in full. */
export async function openRehearsal(db: Db, token: string) {
  const o = await openAccess(db, token);
  if (!o) return null;
  const [r] = await db.select().from(rehearsals)
    .where(and(eq(rehearsals.coacheeId, o.coachee.id), eq(rehearsals.standing, false), inArray(rehearsals.status, ["offered", "consented"]), gt(rehearsals.expiresAt, new Date())))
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

/** The AI calls this while it talks to put a short key learning or action point on the coachee's screen. It is not a repeat of the speech. */
export const KEY_POINT_TOOL = {
  type: "function", name: "add_key_point",
  description: "Put one short key point on the person's screen. Use it for a real learning or a concrete next action from your advice or feedback, not to repeat what you said. Maximum 18 words.",
  parameters: { type: "object", properties: { kind: { type: "string", enum: ["learning", "action"] }, text: { type: "string", description: "The point, in plain words, 18 words or fewer" } }, required: ["kind", "text"] },
} as const;

/** The AI calls this to move the shared document on the person's screen to the page and spot it is talking about. */
export const SHOW_PART_TOOL = {
  type: "function", name: "show_part",
  description: "Move the shared document on the person's screen to a page and a vertical position, and highlight it, while you comment on that part. Use it every time you refer to a specific place in the document, and give a very short note each time. Only use it when a document has been shared.",
  parameters: { type: "object", properties: { page: { type: "integer", description: "Page number, starting at 1" }, position: { type: "integer", description: "How far down the page, 0 (top) to 100 (bottom)" }, note: { type: "string", description: "A short hand-written style note of at most six words, written beside that spot while you explain it, such as 'say the number first'" } }, required: ["page", "position"] },
} as const;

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
    body: JSON.stringify({ expires_after: { anchor: "created_at", seconds: 120 }, session: { type: "realtime", model, instructions, audio: { input: { transcription: { model: process.env.OPENAI_TRANSCRIBE_MODEL || "gpt-4o-mini-transcribe" }, noise_reduction: { type: "far_field" }, turn_detection: { type: "server_vad", threshold: 0.75, prefix_padding_ms: 300, silence_duration_ms: 800, create_response: false, interrupt_response: true } }, output: { voice } }, tools: [KEY_POINT_TOOL, SHOW_PART_TOOL], tool_choice: "auto" } }),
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
  if (r.standing) {
    // Standing practices are limited per coachee per week, set by the coach, and only while access is on and consent is current.
    const st = await standingStatus(db, token);
    if (!st || !st.enabled) throw new Error("Practice access is switched off. Ask your coach.");
    if (!st.consented) throw new Error("Please confirm the practice terms first");
    if (st.remaining <= 0) throw new Error("You have used this week's practices. They come back as the week rolls on.");
  } else {
    const used = await db.select({ id: rehearsals.id }).from(rehearsals).where(and(eq(rehearsals.coachId, r.coachId), eq(rehearsals.standing, false), gte(rehearsals.startedAt, since)));
    if (used.length >= MAX_PER_MONTH) throw new Error("The monthly limit of practice sessions has been reached. Ask your coach.");
  }
  const model = realtimeModel();
  const cost = practiceCredits(r.maxMinutes);
  if (!(await canAfford(db, r.coachId, cost))) throw new Error("Your coach's practice credits have run out. Let your coach know.");
  const [cl] = await db.select({ label: coachees.label }).from(coachees).where(eq(coachees.id, coacheeId)).limit(1);
  const minted = await mint({ instructions: buildInstructions(r, greetingName(cl?.label)), voice: r.voice, model });
  // Mark started only after the key exists, and only if nobody else started it in the meantime.
  const claimed = await db.update(rehearsals).set({ status: "started", startedAt: new Date() }).where(and(eq(rehearsals.id, r.id), eq(rehearsals.status, "consented"))).returning({ id: rehearsals.id });
  if (claimed.length === 0) throw new Error("This practice has already been started");
  const paid = await chargePractice(db, r.coachId, cost, r.id);
  if (!paid) {
    await db.update(rehearsals).set({ status: "consented", startedAt: null }).where(eq(rehearsals.id, r.id));
    throw new Error("Your coach's practice credits have run out. Let your coach know.");
  }
  await audit(db, { actorId: `coachee:${coacheeId}`, action: "rehearsal.started", entity: "rehearsal", entityId: r.id, coacheeId, meta: { model, maxMinutes: r.maxMinutes, credits: cost } });
  return { secret: minted.value, model, maxSeconds: r.maxMinutes * 60, personaName: r.personaName };
}

export type Turn = { who: "me" | "partner"; text: string };
export const RETENTION_MONTHS = 12;

/** Cleans what the phone sent: only the two roles, no empty turns, sensible lengths. */
export function cleanTranscript(raw: unknown): Turn[] {
  if (!Array.isArray(raw)) return [];
  const out: Turn[] = [];
  let total = 0;
  for (const t of raw.slice(0, 400)) {
    const who = (t as Turn)?.who === "partner" ? "partner" : (t as Turn)?.who === "me" ? "me" : null;
    const text = typeof (t as Turn)?.text === "string" ? (t as Turn).text.trim().slice(0, 4000) : "";
    if (!who || !text) continue;
    total += text.length; if (total > 150_000) break;
    out.push({ who, text });
  }
  return out;
}

/** Ends the call. Seconds are clamped to the agreed length. The transcript is kept encrypted for 12 months. The summary is the coachee's own note and is shown to the coach only if they chose to share it. */
/** Token counts reported by the browser, kept as plain numbers only (for cost tracking, never shown to the coachee). */
function cleanUsage(u: unknown): Record<string, number> | null {
  if (!u || typeof u !== "object") return null;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(u as Record<string, unknown>)) if (/^[a-zA-Z]{1,12}$/.test(k) && typeof v === "number" && Number.isFinite(v) && v >= 0) out[k] = Math.min(Math.round(v), 5_000_000);
  return Object.keys(out).length ? out : null;
}

export async function endRehearsal(db: Db, cipher: Cipher, token: string, rehearsalId: string, input: { seconds: number; summary?: string; share: boolean; transcript?: unknown; usage?: unknown }) {
  const { r, coacheeId } = await rehearsalForToken(db, token, rehearsalId);
  if (r.status !== "started") throw new Error("This practice is not running");
  const seconds = Math.max(0, Math.min(Math.round(input.seconds) || 0, r.maxMinutes * 60 + 60));
  const text = (input.summary ?? "").trim().slice(0, 1200);
  const share = input.share && text.length > 0;
  const turns = cleanTranscript(input.transcript);
  const retainUntil = new Date(); retainUntil.setMonth(retainUntil.getMonth() + RETENTION_MONTHS);
  await db.update(rehearsals).set({
    status: "ended", endedAt: new Date(), seconds, usage: cleanUsage(input.usage),
    summaryEnc: share ? cipher.encrypt(text) : null, summarySharedAt: share ? new Date() : null,
    transcriptEnc: turns.length ? cipher.encrypt(JSON.stringify(turns)) : null, retainUntil: turns.length ? retainUntil : null,
  }).where(eq(rehearsals.id, r.id));
  await audit(db, { actorId: `coachee:${coacheeId}`, action: "rehearsal.ended", entity: "rehearsal", entityId: r.id, coacheeId, meta: { seconds, shared: share, turns: turns.length } });
}

/** The coach's list. Shows the transcript (the coachee agreed to this on the consent screen) and the summary only if shared. */
export async function rehearsalsForCoach(db: Db, cipher: Cipher, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const rows = await db.select().from(rehearsals).where(eq(rehearsals.coacheeId, c.id)).orderBy(desc(rehearsals.createdAt)).limit(30);
  return rows.map((r) => ({
    id: r.id, personaName: r.personaName, scenario: r.scenario, mood: r.mood, maxMinutes: r.maxMinutes, status: r.status, standing: r.standing,
    seconds: r.seconds, at: r.endedAt ?? r.createdAt, summary: r.summarySharedAt && r.summaryEnc ? cipher.decrypt(r.summaryEnc) : null,
    transcript: r.transcriptEnc ? (JSON.parse(cipher.decrypt(r.transcriptEnc)) as Turn[]) : null, retainUntil: r.retainUntil,
  }));
}

/** The coachee's own past practices with their transcripts. */
export async function myPractices(db: Db, cipher: Cipher, token: string) {
  const o = await openAccess(db, token);
  if (!o) return [];
  const rows = await db.select().from(rehearsals).where(and(eq(rehearsals.coacheeId, o.coachee.id), eq(rehearsals.status, "ended"))).orderBy(desc(rehearsals.endedAt)).limit(30);
  return rows.map((r) => ({ id: r.id, personaName: r.personaName, at: r.endedAt!, seconds: r.seconds ?? 0, transcript: r.transcriptEnc ? (JSON.parse(cipher.decrypt(r.transcriptEnc)) as Turn[]) : null, retainUntil: r.retainUntil }));
}

async function wipe(db: Db, rehearsalId: string) {
  await db.update(rehearsals).set({ transcriptEnc: null, retainUntil: null, transcriptDeletedAt: new Date(), summaryEnc: null, summarySharedAt: null }).where(eq(rehearsals.id, rehearsalId));
}

/** The coachee deletes one transcript (and its summary). */
export async function deleteMyTranscript(db: Db, token: string, rehearsalId: string) {
  const { r, coacheeId } = await rehearsalForToken(db, token, rehearsalId);
  await wipe(db, r.id);
  await audit(db, { actorId: `coachee:${coacheeId}`, action: "rehearsal.transcript_deleted", entity: "rehearsal", entityId: r.id, coacheeId });
}

/** The coach deletes one transcript on request. */
export async function deleteTranscriptAsCoach(db: Db, actor: Actor, coacheeId: string, rehearsalId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const [r] = await db.select().from(rehearsals).where(and(eq(rehearsals.id, rehearsalId), eq(rehearsals.coacheeId, c.id))).limit(1);
  if (!r) throw new Error("Not found");
  await wipe(db, r.id);
  await audit(db, { actorId: actor.userId, action: "rehearsal.transcript_deleted", entity: "rehearsal", entityId: r.id, coacheeId: c.id, ip: actor.ip });
}

/** Run by the scheduler. Removes every transcript past its 12 months. */
export async function purgeExpiredTranscripts(db: Db, now = new Date()): Promise<number> {
  const due = await db.select({ id: rehearsals.id }).from(rehearsals).where(and(lte(rehearsals.retainUntil, now), isNotNull(rehearsals.transcriptEnc)));
  for (const d of due) await wipe(db, d.id);
  return due.length;
}

// ---------- Standing access (coach switches it on once; the coachee can then practise any time within limits) ----------

export type Scenario = { id: string; personaName: string; scenario: string; mood: string; voice: string };
export type StandingInput = { enabled: boolean; weekly: number; minutes: number; scenarios: Omit<Scenario, "id">[] };

function checkScenario(x: Omit<Scenario, "id">): Omit<Scenario, "id"> {
  const personaName = x.personaName.trim();
  const scenario = x.scenario.trim();
  if (!/^[\p{L}][\p{L} '-]{1,24}$/u.test(personaName)) throw new Error("Give each persona a made-up first name");
  if (scenario.length < 20) throw new Error("Describe each situation in a sentence or two");
  if (scenario.length > 700) throw new Error("Keep each situation under 700 characters");
  if (!MOODS.some(([k]) => k === x.mood)) throw new Error("Choose a mood");
  if (!(VOICES as readonly string[]).includes(x.voice)) throw new Error("Choose a voice");
  return { personaName, scenario, mood: x.mood, voice: x.voice };
}

/** Coach: turn standing practice on or off and set the limits and the scenarios the coachee may pick from. */
export async function setStandingAccess(db: Db, actor: Actor, coacheeId: string, input: StandingInput) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const weekly = Math.round(input.weekly), minutes = Math.round(input.minutes);
  if (!(weekly >= 1 && weekly <= MAX_WEEKLY)) throw new Error(`Choose between 1 and ${MAX_WEEKLY} practices a week`);
  if (!(minutes >= 3 && minutes <= MAX_MINUTES)) throw new Error(`Choose up to ${MAX_MINUTES} minutes`);
  if (input.scenarios.length > 5) throw new Error("Up to 5 scenarios");
  const scenarios: Scenario[] = input.scenarios.map((x) => ({ id: crypto.randomUUID(), ...checkScenario(x) }));
  await db.update(coachees).set({ practiceEnabled: input.enabled, practiceWeekly: weekly, practiceMinutes: minutes, practiceScenarios: scenarios }).where(eq(coachees.id, c.id));
  if (!input.enabled) await db.update(rehearsals).set({ status: "cancelled" }).where(and(eq(rehearsals.coacheeId, c.id), eq(rehearsals.standing, true), inArray(rehearsals.status, ["offered", "consented"])));
  await audit(db, { actorId: actor.userId, action: "rehearsal.standing_set", entity: "coachee", entityId: c.id, coacheeId: c.id, ip: actor.ip, meta: { enabled: input.enabled, weekly, minutes, scenarios: scenarios.length } });
}

/** What the coachee's practice page needs. */
export async function standingStatus(db: Db, token: string) {
  const o = await openAccess(db, token);
  if (!o) return null;
  const c = o.coachee;
  const [row] = await db.select({ enabled: coachees.practiceEnabled, weekly: coachees.practiceWeekly, minutes: coachees.practiceMinutes, scenarios: coachees.practiceScenarios, consentVersion: coachees.practiceConsentVersion, consentAt: coachees.practiceConsentAt }).from(coachees).where(eq(coachees.id, c.id)).limit(1);
  if (!row) return null;
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const used = await db.select({ id: rehearsals.id }).from(rehearsals).where(and(eq(rehearsals.coacheeId, c.id), eq(rehearsals.standing, true), gte(rehearsals.startedAt, weekAgo)));
  return {
    enabled: row.enabled, weekly: row.weekly, minutes: row.minutes, scenarios: (row.scenarios ?? []) as Scenario[],
    consented: !!row.consentAt && row.consentVersion >= CONSENT_VERSION,
    used: used.length, remaining: Math.max(0, row.weekly - used.length),
  };
}

/** Coachee: agree to the practice terms (transcript kept, who reads it, 12 months, OpenAI outside the UAE). */
export async function consentStanding(db: Db, token: string) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  const [row] = await db.select({ enabled: coachees.practiceEnabled }).from(coachees).where(eq(coachees.id, o.coachee.id)).limit(1);
  if (!row?.enabled) throw new Error("Practice is not switched on");
  await db.update(coachees).set({ practiceConsentAt: new Date(), practiceConsentVersion: CONSENT_VERSION }).where(eq(coachees.id, o.coachee.id));
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: "rehearsal.standing_consented", entity: "coachee", entityId: o.coachee.id, coacheeId: o.coachee.id, meta: { version: CONSENT_VERSION } });
}

/** Coachee: withdraw. Stops new practices. If asked, also deletes every transcript and summary. */
export async function withdrawStanding(db: Db, token: string, deleteAll: boolean) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  await db.update(coachees).set({ practiceConsentAt: null, practiceConsentVersion: 0 }).where(eq(coachees.id, o.coachee.id));
  await db.update(rehearsals).set({ status: "cancelled" }).where(and(eq(rehearsals.coacheeId, o.coachee.id), eq(rehearsals.standing, true), inArray(rehearsals.status, ["offered", "consented"])));
  if (deleteAll) await db.update(rehearsals).set({ transcriptEnc: null, retainUntil: null, transcriptDeletedAt: new Date(), summaryEnc: null, summarySharedAt: null }).where(and(eq(rehearsals.coacheeId, o.coachee.id), isNotNull(rehearsals.transcriptEnc)));
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: "rehearsal.standing_withdrawn", entity: "coachee", entityId: o.coachee.id, coacheeId: o.coachee.id, meta: { deleteAll } });
}

/** Coachee picks a scenario. Creates a ready-to-start practice. The weekly allowance is charged only when the call really starts. */
export async function createStandingPractice(db: Db, token: string, scenarioId: string) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  const st = await standingStatus(db, token);
  if (!st || !st.enabled) throw new Error("Practice is not switched on. Ask your coach.");
  if (!st.consented) throw new Error("Please confirm the practice terms first");
  if (st.remaining <= 0) throw new Error("You have used this week's practices");
  let sc: { id: string; personaName: string; scenario: string; mood: string; voice: string } | undefined;
  if (scenarioId.startsWith("experiment:")) {
    const [cm] = await db.select().from(commitments).where(and(eq(commitments.id, scenarioId.slice(11)), eq(commitments.coacheeId, o.coachee.id))).limit(1);
    if (!cm) throw new Error("Experiment not found");
    sc = { id: scenarioId, personaName: "Sam", mood: "neutral", voice: "marin",
      scenario: `Your agreed experiment: "If ${cm.trigger}, I will ${cm.action}." Sam plays the other person involved and reacts as that person realistically would. Sam sets the scene in one sentence, then you try it.${cm.fallback ? ` If it gets hard, your agreed fallback is: ${cm.fallback}.` : ""}` };
  } else sc = scenarioId === OPEN_SCENARIO_ID
    ? { id: OPEN_SCENARIO_ID, personaName: OPEN_PERSONA, scenario: OPEN_SCENARIO_TEXT, mood: "neutral", voice: "marin" }
    : st.scenarios.find((x) => x.id === scenarioId);
  if (!sc) throw new Error("Choose a scenario");
  const [owner] = await db.select({ coachId: coachees.coachId }).from(coachees).where(eq(coachees.id, o.coachee.id)).limit(1);
  await db.update(rehearsals).set({ status: "cancelled" }).where(and(eq(rehearsals.coacheeId, o.coachee.id), eq(rehearsals.standing, true), inArray(rehearsals.status, ["offered", "consented"])));
  const now = new Date();
  const [row] = await db.insert(rehearsals).values({
    coacheeId: o.coachee.id, coachId: owner!.coachId, personaName: sc.personaName, scenario: sc.scenario, mood: sc.mood, voice: sc.voice, maxMinutes: st.minutes,
    standing: true, status: "consented", consentAt: now, expiresAt: new Date(now.getTime() + 86_400_000),
  }).returning({ id: rehearsals.id });
  return { id: row!.id };
}
