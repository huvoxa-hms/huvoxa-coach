import { and, asc, eq, isNull, desc } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/lib/db";
import { commitments, debriefs, deidRuns, goals, missedItems, questions, sessions, transcripts } from "@/lib/db/schema";
import { makeStructured, runAi } from "@/lib/ai/gateway";
import type { AiProvider } from "@/lib/ai/provider";
import { deidentify, finalise, restoreApproved } from "@/lib/privacy/deidentify";
import { loadVault } from "@/lib/privacy/vault";
import type { Actor } from "@/lib/security/access";
import { requireOwnSession } from "@/lib/security/access";
import { audit } from "@/lib/security/audit";
import type { Cipher } from "@/lib/security/crypto";
import { hiddenIds } from "@/lib/library/questions";
import { moveSession } from "./session";
import { computeCoachMetrics } from "./metrics";
import { resolveModel } from "@/lib/model/custom-models";
import { coachees as coacheesTable } from "@/lib/db/schema";

const yn = z.enum(["yes", "partly", "no"]);
export const DebriefOutput = z.object({
  summary: z.string(),
  layer_coverage: z.object({ relationship: z.number(), insight: z.number(), change: z.number(), transfer: z.number() }),
  questions: z.array(z.object({ id: z.string(), asked: z.boolean(), evidence_quote: z.string().optional() })),
  missed_opportunities: z.array(z.object({ quote: z.string(), why: z.string(), suggested_question: z.string() })),
  goal_quality: z.object({ specific: yn, observable: yn, owned: yn, tied_to_moment: yn }),
  commitments: z.array(z.object({ trigger: z.string(), action: z.string(), fallback: z.string().optional(), due: z.string().optional() })),
  coach_feedback: z.object({ went_well: z.array(z.string()), improve: z.array(z.string()) }),
  boundary_flags: z.array(z.object({ quote: z.string(), note: z.string(), suggested_step: z.enum(["contract", "refer", "supervision"]).default("contract") })),
  risk_flags: z.array(z.object({ quote: z.string(), note: z.string() })),
  next_focus: z.array(z.string()),
  stage_coverage: z.array(z.object({ id: z.string(), covered: yn, evidence_quote: z.string().optional() })).optional(),
});
export type DebriefOutput = z.infer<typeof DebriefOutput>;

export class DebriefParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DebriefParseError";
  }
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/** Evidence governance: a quote is only trusted if it appears word for word in the transcript. */
export function quoteExists(transcript: string, quote: string): boolean {
  const q = norm(quote);
  return q.length > 0 && norm(transcript).includes(q);
}

export function parseDebrief(raw: string): DebriefOutput {
  const a = raw.indexOf("{");
  const b = raw.lastIndexOf("}");
  if (a < 0 || b < a) throw new DebriefParseError("The AI did not return structured feedback");
  let json: unknown;
  try {
    json = JSON.parse(raw.slice(a, b + 1));
  } catch {
    throw new DebriefParseError("The AI returned malformed feedback");
  }
  const r = DebriefOutput.safeParse(json);
  if (!r.success) throw new DebriefParseError(`Feedback did not match the expected structure: ${r.error.issues[0]?.path.join(".")}`);
  return r.data;
}

function normaliseCoverage(c: DebriefOutput["layer_coverage"]) {
  const total = c.relationship + c.insight + c.change + c.transfer;
  if (total <= 0) return { relationship: 0, insight: 0, change: 0, transfer: 0 };
  const f = (n: number) => Math.round((n / total) * 100);
  return { relationship: f(c.relationship), insight: f(c.insight), change: f(c.change), transfer: f(c.transfer) };
}

const INSTRUCTION = `Analyse this coaching session against the four-layer model and return ONE JSON object with these keys:
summary (string), layer_coverage (numbers for relationship, insight, change, transfer: share of session time), questions (array of {id, asked, evidence_quote} for EVERY question listed in <data>, asked judged by meaning not exact words), missed_opportunities (array of {quote, why, suggested_question}: moments the coachee opened a door that was not explored), goal_quality ({specific, observable, owned, tied_to_moment} each "yes", "partly" or "no"), commitments (array of {trigger, action, fallback, due}), coach_feedback ({went_well: string[], improve: string[]}), boundary_flags (array of {quote, note, suggested_step}: where the session moved into personal or therapeutic territory; suggested_step is "contract" if the coach can contract for it, "refer" if it needs a therapist or other professional, "supervision" if the coach should take it to supervision; never diagnose), risk_flags (array of {quote, note}), next_focus (string[] of 2 to 4 items).
If <data>.modelStages is not empty, also return stage_coverage: an array with one {id, covered: "yes"|"partly"|"no", evidence_quote} for EVERY stage listed, judged by meaning. evidence_quote is optional and must be copied exactly from the transcript.
All quotes must be copied exactly from the transcript.`;

export async function runDebrief(
  deps: { db: Db; cipher: Cipher; providerOverride?: AiProvider },
  actor: Actor,
  sessionId: string,
) {
  const { db, cipher } = deps;
  const s = await requireOwnSession(db, actor, sessionId);
  if (s.status !== "awaiting_approval") throw new Error("The transcript has not been approved for analysis");

  const [run] = await db.select().from(deidRuns).where(and(eq(deidRuns.sessionId, sessionId), eq(deidRuns.status, "approved"))).limit(1);
  if (!run) throw new Error("No approved de-identification run");
  const [t] = await db.select().from(transcripts).where(eq(transcripts.sessionId, sessionId)).limit(1);
  if (!t?.segments) throw new Error("No de-identified transcript");

  // Rebuild the text exactly as it was approved. restoreApproved refuses anything that differs.
  const rendered = t.segments.map((x) => {
    const mm = String(Math.floor(x.startSec / 60)).padStart(2, "0");
    const ss = String(Math.floor(x.startSec % 60)).padStart(2, "0");
    const who = x.speaker === "coach" ? "Coach" : x.speaker === "coachee" ? "Coachee" : "Speaker";
    return `[${mm}:${ss}] ${who}: ${x.text}`;
  }).join("\n");
  const text = restoreApproved(rendered, run.outputHash);

  // Free text that goes along with the transcript is cleaned the same way; anything uncertain is redacted.
  const entities = await loadVault(db, cipher, s.coacheeId);
  const clean = (v: string | null | undefined) => {
    if (!v) return null;
    const d = deidentify(v, entities);
    return finalise(d, entities, d.flags.map((_, i) => ({ flagIndex: i, action: "redact" as const }))) as string;
  };
  const [goal] = await db.select().from(goals).where(and(eq(goals.coacheeId, s.coacheeId), eq(goals.status, "active"))).orderBy(desc(goals.createdAt)).limit(1);
  const qs = await db.select().from(questions).where(and(eq(questions.active, true), eq(questions.layer, s.currentLayer ?? "change")));
  const hidden = await hiddenIds(db, actor.userId);
  const [cch] = await db.select().from(coacheesTable).where(eq(coacheesTable.id, s.coacheeId)).limit(1);
  const model = await resolveModel(db, cch?.coachingModel);
  const stages = model.id === "huvoxa" ? [] : model.stages;
  const extra = makeStructured(
    {
      currentLayer: s.currentLayer,
      goal: goal ? { text: clean(goal.text), behaviour: clean(goal.evidenceBehaviour), perception: clean(goal.evidencePerception), impact: clean(goal.evidenceImpact) } : null,
      questions: qs.filter((q) => (!q.ownerCoachId || q.ownerCoachId === actor.userId) && !hidden.has(q.id)).map((q) => ({ id: q.id, text: q.text, intent: q.intent })),
      liveTags: s.liveTags,
      modelStages: stages.map((st) => ({ id: st.id, label: st.label, purpose: st.purpose })),
    },
    entities,
  );

  const { text: raw } = await runAi(
    { db, cipher, coachId: actor.userId, sessionId, purpose: "debrief", instruction: INSTRUCTION, providerOverride: deps.providerOverride, maxTokens: 6000, check: (t) => { parseDebrief(t); } },
    { class: "deidentified_text", text, deidRunId: run.id, extra },
  );
  const out = parseDebrief(raw);

  // Trust only quotes that exist in the transcript. Risk flags are never dropped: an unverified one is marked, not hidden.
  const mark = <T extends { quote: string }>(items: T[]) => items.map((i) => ({ ...i, verified: quoteExists(text, i.quote) }));
  const coverage = normaliseCoverage(out.layer_coverage);
  const questionCoverage = out.questions.map((q) => ({ questionId: q.id, asked: q.asked, evidenceQuote: q.evidence_quote ?? null, verified: q.evidence_quote ? quoteExists(text, q.evidence_quote) : null }));

  await db.insert(debriefs).values({
    sessionId, summary: out.summary, layerCoverage: coverage, questionCoverage,
    missedOpportunities: mark(out.missed_opportunities), goalQuality: out.goal_quality, coachFeedback: out.coach_feedback,
    boundaryFlags: mark(out.boundary_flags), riskFlags: mark(out.risk_flags), nextFocus: out.next_focus,
    coachMetrics: computeCoachMetrics(t.segments),
    stageCoverage: stages.length ? stages.map((st) => { const r = (out.stage_coverage ?? []).find((x) => x.id === st.id); return { id: st.id, label: st.label, covered: r?.covered ?? "no", evidenceQuote: r?.evidence_quote ?? null, verified: r?.evidence_quote ? quoteExists(text, r.evidence_quote) : null }; }) : null,
  }).onConflictDoNothing();

  for (const c of out.commitments) {
    await db.insert(commitments).values({ coacheeId: s.coacheeId, sessionId, trigger: c.trigger, action: c.action, fallback: c.fallback ?? null });
  }
  // What was missed becomes the first item of the next briefing.
  for (const m of out.missed_opportunities) await db.insert(missedItems).values({ coacheeId: s.coacheeId, sourceSessionId: sessionId, kind: "opening", text: m.suggested_question });
  const allQs = new Map(qs.map((q) => [q.id, q.text]));
  for (const q of out.questions.filter((x) => !x.asked)) {
    const qt = allQs.get(q.id);
    if (qt) await db.insert(missedItems).values({ coacheeId: s.coacheeId, sourceSessionId: sessionId, kind: "question", text: qt });
  }
  // Earlier carried-over questions that were asked this time are now resolved.
  const askedTexts = new Set(out.questions.filter((x) => x.asked).map((x) => allQs.get(x.id)).filter(Boolean) as string[]);
  const open = await db.select().from(missedItems).where(and(eq(missedItems.coacheeId, s.coacheeId), isNull(missedItems.resolvedInSessionId), eq(missedItems.kind, "question"))).orderBy(asc(missedItems.createdAt));
  for (const m of open) if (m.sourceSessionId !== sessionId && askedTexts.has(m.text)) await db.update(missedItems).set({ resolvedInSessionId: sessionId }).where(eq(missedItems.id, m.id));

  // The raw transcript is no longer needed once the analysis is stored.
  await db.update(transcripts).set({ rawEnc: null, rawPurgedAt: new Date() }).where(eq(transcripts.sessionId, sessionId));
  await moveSession(db, sessionId, "analysed");
  await audit(db, { actorId: actor.userId, action: "debrief.created", entity: "session", entityId: sessionId, coacheeId: s.coacheeId, meta: { riskFlags: out.risk_flags.length } });
  return { ...out, layer_coverage: coverage };
}
