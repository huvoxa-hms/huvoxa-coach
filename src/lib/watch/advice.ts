import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/lib/db";
import { coachees, coachInsights, goals } from "@/lib/db/schema";
import { deidentify, finalise } from "@/lib/privacy/deidentify";
import { loadVault } from "@/lib/privacy/vault";
import { makeStructured, runAi } from "@/lib/ai/gateway";
import type { AiProvider } from "@/lib/ai/provider";
import { audit } from "@/lib/security/audit";
import type { Cipher } from "@/lib/security/crypto";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";
import { sharedReportTexts } from "@/lib/phase2/reports";
import { signalHash, signalsForCoach } from "./signals";

type Deps = { db: Db; cipher: Cipher; providerOverride?: AiProvider };
const LABEL = /\b(Coachee [A-Z]|Sponsor [A-Z]|Team member \d+|Company [A-Z]|Place \d+|Person \d+)\b/;

const INSTRUCTION = `You are a senior coaching supervisor quietly watching a coachee's progress for their coach. <data> holds the coachee's goal, coaching type, excerpts of assessment reports the coachee chose to share (assessmentReports, use them to ground your advice) and signals the app detected from their activity (counts and labels only).
Write what the coach should know and do next. Plain business language, direct, no flattery, no therapy, no diagnosis, never invent facts that are not in <data>.
Return JSON only: {"headline": "one sentence: what is going on (max 160 chars)", "focus": "the one thing to explore in the next conversation (max 200 chars)", "steps": ["2 to 4 concrete actions for the coach, each max 160 chars"], "themes": ["1 to 3 short development themes, 2-4 words each, e.g. 'delegating work'"]}`;

function parse(raw: string) {
  const a = raw.indexOf("{"), b = raw.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("The AI did not return usable text. Try again.");
  const out = z.object({ headline: z.string().min(5).max(220), focus: z.string().min(3).max(260), steps: z.array(z.string().min(3).max(220)).min(1).max(5), themes: z.array(z.string().min(2).max(40)).max(4) }).safeParse(JSON.parse(raw.slice(a, b + 1)));
  if (!out.success) throw new Error("The AI returned the wrong shape. Try again.");
  const d = out.data;
  if ([d.headline, d.focus, ...d.steps].some((t) => LABEL.test(t))) throw new Error("The AI returned nothing usable. Try again.");
  return d;
}

/** A de-identifying cleaner for this coachee's free text (their goal). Names never leave the vault. */
export async function cleanerFor(deps: Deps, coacheeId: string) {
  const entities = await loadVault(deps.db, deps.cipher, coacheeId);
  const clean = (v: string | null | undefined) => {
    if (!v) return null;
    const d = deidentify(v, entities);
    return finalise(d, entities, d.flags.map((_, i) => ({ flagIndex: i, action: "redact" as const }))) as string;
  };
  return { entities, clean };
}

/**
 * One AI review of one coachee. It runs only when the set of detected signals has changed since the last review,
 * so a quiet coachee does not cost credits every week. The coach reads it; nothing reaches the coachee.
 */
export async function reviewCoachee(deps: Deps, actor: Actor, coacheeId: string, opts: { force?: boolean } = {}): Promise<"created" | "unchanged"> {
  const { db, cipher } = deps;
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const sigs = (await signalsForCoach(db, actor.userId)).filter((s) => s.coacheeId === c.id);
  const hash = signalHash(sigs) || "none";
  const [last] = await db.select().from(coachInsights).where(eq(coachInsights.coacheeId, c.id)).orderBy(desc(coachInsights.createdAt)).limit(1);
  if (!opts.force && last && last.signalHash === hash) return "unchanged";
  const { entities, clean } = await cleanerFor(deps, c.id);
  const [goal] = await db.select().from(goals).where(and(eq(goals.coacheeId, c.id), eq(goals.status, "active"))).orderBy(desc(goals.createdAt)).limit(1);
  const payload = makeStructured({
    goal: goal ? clean(goal.text) : null,
    coachingType: c.coachingType ?? null,
    signals: sigs.map((s) => ({ what: s.title, detail: s.why })),
    assessmentReports: (await sharedReportTexts(db, cipher, c.id)).map((t) => clean(t.slice(0, 3500))),
  }, entities);
  const { text } = await runAi({ db, cipher, coachId: actor.userId, purpose: "insight", instruction: INSTRUCTION, providerOverride: deps.providerOverride, maxTokens: 900, check: (t) => { parse(t); } }, { class: "structured_labels", payload });
  const d = parse(text);
  await db.update(coachInsights).set({ dismissedAt: new Date() }).where(and(eq(coachInsights.coacheeId, c.id), isNull(coachInsights.dismissedAt)));
  await db.insert(coachInsights).values({ coachId: actor.userId, coacheeId: c.id, signalHash: hash, content: d });
  await audit(db, { actorId: actor.userId, action: "insight.created", entity: "coachee", entityId: c.id, coacheeId: c.id });
  return "created";
}

export async function latestInsight(db: Db, coacheeId: string) {
  const [i] = await db.select().from(coachInsights).where(and(eq(coachInsights.coacheeId, coacheeId), isNull(coachInsights.dismissedAt))).orderBy(desc(coachInsights.createdAt)).limit(1);
  return i ?? null;
}
void coachees;
