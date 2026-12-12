import { and, desc, eq, isNull, lte } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/lib/db";
import { coacheeFeedback, coacheeNotes, coacheeTips, commitments, debriefs, goals, sessions } from "@/lib/db/schema";
import { deidentify, finalise } from "@/lib/privacy/deidentify";
import { loadVault } from "@/lib/privacy/vault";
import { makeStructured, runAi } from "@/lib/ai/gateway";
import type { AiProvider } from "@/lib/ai/provider";
import { audit } from "@/lib/security/audit";
import type { Cipher } from "@/lib/security/crypto";
import { requireOwnCoachee, requireOwnSession, type Actor } from "@/lib/security/access";

/**
 * Between-session advice and reflection feedback (spec s18). The AI only ever sees labels and de-identified text.
 * It drafts. The coach edits and approves. The coachee sees nothing until then.
 */
type Deps = { db: Db; cipher: Cipher; providerOverride?: AiProvider };
const DAY = 86_400_000;
const LABEL = /\b(Coachee [A-Z]|Sponsor [A-Z]|Team member \d+|Company [A-Z]|Place \d+|Person \d+)\b/;

const TIPS_INSTRUCTION = `You help a coach support their coachee between sessions. From <data> write up to 3 short tips for the coachee, in plain business language, spoken to "you".
Each tip must tie to the goal or to an experiment the coachee agreed, give one small thing to try or notice, and be at most 220 characters.
Do not use labels such as "Coachee A". Do not diagnose, give therapy or medical advice, or invent facts that are not in <data>.
Return JSON only: {"tips":[{"day":1-6,"text":"..."}]} where day is how many days after the session the tip should appear.`;

const REPLY_INSTRUCTION = `A coachee wrote or spoke a short reflection after a work meeting (see <data>.reflection). Write feedback for them on their own approach, in plain business language, spoken to "you", at most 120 words.
Cover: what worked, one thing to try next time, and how it links to their goal or an agreed experiment if one fits.
Do not use labels such as "Coachee A". Do not diagnose, give therapy or medical advice, or invent facts.
Return JSON only: {"text":"..."}`;

const RECAP_INSTRUCTION = `You help a coach write a short recap of a coaching session for the coachee to read afterwards. Use <data> only. Write at most 150 words in plain business language, spoken to "you".
Cover: what you worked on, one thing that stood out, and what you agreed to try before the next session. Do not use labels such as "Coachee A". Do not diagnose, give therapy or medical advice, quote the conversation, or invent facts that are not in <data>.
Return JSON only: {"text":"..."}`;

const TipsShape = z.object({ tips: z.array(z.object({ day: z.number().int().min(1).max(6), text: z.string().min(10).max(300) })).max(4) });
function tipsOf(text: string) {
  const out = TipsShape.safeParse(json(text));
  if (!out.success) throw new Error("The AI returned tips in the wrong shape. Try again.");
  const tips = out.data.tips.filter((t) => !LABEL.test(t.text));
  if (tips.length === 0) throw new Error("The AI returned nothing usable. Try again.");
  return tips;
}
function textOf(text: string, min: number, max: number) {
  const out = z.object({ text: z.string().min(min).max(max) }).safeParse(json(text));
  if (!out.success || LABEL.test(out.data.text)) throw new Error("The AI returned nothing usable. Try again.");
  return out.data.text;
}
function json(raw: string): unknown {
  const a = raw.indexOf("{"), b = raw.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("The AI did not return usable text. Try again.");
  try { return JSON.parse(raw.slice(a, b + 1)); } catch { throw new Error("The AI returned malformed text. Try again."); }
}

async function cleaner(deps: Deps, coacheeId: string) {
  const entities = await loadVault(deps.db, deps.cipher, coacheeId);
  const clean = (v: string | null | undefined) => {
    if (!v) return null;
    const d = deidentify(v, entities);
    return finalise(d, entities, d.flags.map((_, i) => ({ flagIndex: i, action: "redact" as const }))) as string;
  };
  return { entities, clean };
}

export async function draftTips(deps: Deps, actor: Actor, sessionId: string) {
  const { db, cipher } = deps;
  const s = await requireOwnSession(db, actor, sessionId);
  if (!["analysed", "closed"].includes(s.status)) throw new Error("Tips can be drafted once the debrief is ready");
  const [d] = await db.select().from(debriefs).where(eq(debriefs.sessionId, sessionId)).limit(1);
  if (!d) throw new Error("No debrief for this session");
  const { entities, clean } = await cleaner(deps, s.coacheeId);
  const [goal] = await db.select().from(goals).where(and(eq(goals.coacheeId, s.coacheeId), eq(goals.status, "active"))).orderBy(desc(goals.createdAt)).limit(1);
  const cms = await db.select().from(commitments).where(eq(commitments.sessionId, sessionId));
  const payload = makeStructured({
    summary: d.summary, nextFocus: d.nextFocus,
    goal: goal ? clean(goal.text) : null,
    experiments: cms.map((c) => ({ when: clean(c.trigger), do: clean(c.action) })),
  }, entities);
  const { text } = await runAi({ db, cipher, coachId: actor.userId, sessionId, purpose: "coachee_feedback", instruction: TIPS_INSTRUCTION, providerOverride: deps.providerOverride, maxTokens: 1200, check: (t) => { tipsOf(t); } }, { class: "structured_labels", payload });
  const tips = tipsOf(text);
  await db.delete(coacheeTips).where(and(eq(coacheeTips.sessionId, sessionId), eq(coacheeTips.kind, "tip"), isNull(coacheeTips.approvedAt)));
  for (const t of tips) await db.insert(coacheeTips).values({ coacheeId: s.coacheeId, coachId: actor.userId, sessionId, kind: "tip", textEnc: cipher.encrypt(t.text), releaseOn: new Date(Date.now() + t.day * DAY) });
  await audit(db, { actorId: actor.userId, action: "tips.drafted", entity: "session", entityId: sessionId, coacheeId: s.coacheeId });
  return tips.length;
}

export async function draftReflectionReply(deps: Deps, actor: Actor, noteId: string) {
  const { db, cipher } = deps;
  const [n] = await db.select().from(coacheeNotes).where(eq(coacheeNotes.id, noteId)).limit(1);
  if (!n || n.kind !== "reflection" || !n.sharedAt) throw new Error("Reflection not found");
  const c = await requireOwnCoachee(db, actor, n.coacheeId);
  const { entities, clean } = await cleaner(deps, c.id);
  const [goal] = await db.select().from(goals).where(and(eq(goals.coacheeId, c.id), eq(goals.status, "active"))).orderBy(desc(goals.createdAt)).limit(1);
  const open = await db.select().from(commitments).where(and(eq(commitments.coacheeId, c.id), eq(commitments.status, "open")));
  const payload = makeStructured({ reflection: clean(cipher.decrypt(n.textEnc)), goal: goal ? clean(goal.text) : null, experiments: open.map((x) => ({ when: clean(x.trigger), do: clean(x.action) })) }, entities);
  const { text } = await runAi({ db, cipher, coachId: actor.userId, purpose: "coachee_feedback", instruction: REPLY_INSTRUCTION, providerOverride: deps.providerOverride, maxTokens: 800, check: (t) => { textOf(t, 10, 1200); } }, { class: "structured_labels", payload });
  const out = z.object({ text: z.string().min(10).max(1200) }).safeParse(json(text));
  if (!out.success || LABEL.test(out.data.text)) throw new Error("The AI returned nothing usable. Try again.");
  await db.delete(coacheeTips).where(and(eq(coacheeTips.sourceNoteId, noteId), isNull(coacheeTips.approvedAt)));
  await db.insert(coacheeTips).values({ coacheeId: c.id, coachId: actor.userId, sourceNoteId: noteId, kind: "reflection_reply", textEnc: cipher.encrypt(out.data.text), releaseOn: new Date() });
  await audit(db, { actorId: actor.userId, action: "reflection_reply.drafted", entity: "coachee_note", entityId: noteId, coacheeId: c.id });
}

/** Coach side: drafts and approved items for one coachee. */
export async function listAdvice(db: Db, cipher: Cipher, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const rows = await db.select().from(coacheeTips).where(eq(coacheeTips.coacheeId, c.id)).orderBy(desc(coacheeTips.createdAt)).limit(60);
  return rows.map((r) => ({ id: r.id, kind: r.kind, sessionId: r.sessionId, sourceNoteId: r.sourceNoteId, text: cipher.decrypt(r.textEnc), releaseOn: r.releaseOn, approved: !!r.approvedAt }));
}

export async function saveAdvice(db: Db, cipher: Cipher, actor: Actor, tipId: string, input: { text: string; approve: boolean }) {
  const [t] = await db.select().from(coacheeTips).where(and(eq(coacheeTips.id, tipId), eq(coacheeTips.coachId, actor.userId))).limit(1);
  if (!t) throw new Error("Not found");
  const text = input.text.trim();
  if (text.length < 5) throw new Error("Write the text first");
  if (text.length > 1200) throw new Error("Keep it under 1200 characters");
  await db.update(coacheeTips).set({ textEnc: cipher.encrypt(text), approvedAt: input.approve ? (t.approvedAt ?? new Date()) : null }).where(eq(coacheeTips.id, tipId));
  await audit(db, { actorId: actor.userId, action: input.approve ? "advice.approved" : "advice.saved", entity: "coachee_tip", entityId: tipId, coacheeId: t.coacheeId });
}

export async function deleteAdvice(db: Db, actor: Actor, tipId: string) {
  const done = await db.delete(coacheeTips).where(and(eq(coacheeTips.id, tipId), eq(coacheeTips.coachId, actor.userId))).returning();
  if (!done[0]) throw new Error("Not found");
}

/** Coachee side: only approved items whose release day has come. */
export async function releasedAdvice(db: Db, cipher: Cipher, coacheeId: string) {
  const rows = await db.select().from(coacheeTips).where(and(eq(coacheeTips.coacheeId, coacheeId), lte(coacheeTips.releaseOn, new Date()))).orderBy(desc(coacheeTips.releaseOn)).limit(40);
  return rows.filter((r) => r.approvedAt).map((r) => ({ id: r.id, kind: r.kind, sourceNoteId: r.sourceNoteId, text: cipher.decrypt(r.textEnc), at: r.releaseOn }));
}


/** The AI drafts a session recap for the coachee. It is saved as an unapproved draft, so the coachee sees nothing until the coach edits and approves it. */
export async function draftRecap(deps: Deps, actor: Actor, sessionId: string) {
  const { db, cipher } = deps;
  const s = await requireOwnSession(db, actor, sessionId);
  if (!["analysed", "closed"].includes(s.status)) throw new Error("A recap can be drafted once the debrief is ready");
  const [d] = await db.select().from(debriefs).where(eq(debriefs.sessionId, sessionId)).limit(1);
  if (!d) throw new Error("No debrief for this session");
  const [existing] = await db.select().from(coacheeFeedback).where(eq(coacheeFeedback.sessionId, sessionId)).limit(1);
  if (existing?.approvedAt) throw new Error("This recap is already approved. Edit the text directly.");
  const { entities, clean } = await cleaner(deps, s.coacheeId);
  const [goal] = await db.select().from(goals).where(and(eq(goals.coacheeId, s.coacheeId), eq(goals.status, "active"))).orderBy(desc(goals.createdAt)).limit(1);
  const cms = await db.select().from(commitments).where(eq(commitments.sessionId, sessionId));
  const payload = makeStructured({
    summary: d.summary, nextFocus: d.nextFocus,
    goal: goal ? clean(goal.text) : null,
    experiments: cms.map((c) => ({ when: clean(c.trigger), do: clean(c.action) })),
  }, entities);
  const { text } = await runAi({ db, cipher, coachId: actor.userId, sessionId, purpose: "coachee_feedback", instruction: RECAP_INSTRUCTION, providerOverride: deps.providerOverride, maxTokens: 700, check: (t) => { textOf(t, 30, 1200); } }, { class: "structured_labels", payload });
  const out = z.object({ text: z.string().min(30).max(1200) }).safeParse(json(text));
  if (!out.success || LABEL.test(out.data.text)) throw new Error("The AI returned nothing usable. Try again.");
  await db.insert(coacheeFeedback).values({ sessionId, coacheeId: s.coacheeId, textEnc: cipher.encrypt(out.data.text), approvedAt: null }).onConflictDoUpdate({ target: coacheeFeedback.sessionId, set: { textEnc: cipher.encrypt(out.data.text), approvedAt: null } });
  await audit(db, { actorId: actor.userId, action: "recap.drafted", entity: "session", entityId: sessionId, coacheeId: s.coacheeId });
}
