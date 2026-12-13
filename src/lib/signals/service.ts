import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { assessmentResults, coachees, commitments, experimentCheckins, goalEvidence, missedItems, sessions, signalDismissals } from "@/lib/db/schema";
import type { Cipher } from "@/lib/security/crypto";
import { getAssessment } from "@/lib/assessments/registry";
import { itemFor } from "@/lib/assessments/explainer";
import { catalogueItem } from "@/lib/assessments/catalogue";

export type Ask = { key: string; text: string; source: string };
export type Recurring = { key: string; text: string; sources: string[] };

const d = (x: Date) => x.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const clip = (s: string, n = 90) => { const t = s.trim().replace(/[.!?]+$/, ""); return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t; };

/**
 * Questions and recurring signals for the next session, chosen by rule from what this coachee has actually recorded.
 * Every item names its source and date so the coach can trace it, and one the coach dismisses never comes back for that coachee.
 */
export async function coachSignals(db: Db, cipher: Cipher, coachId: string, coacheeId: string): Promise<{ asks: Ask[]; recurring: Recurring[] }> {
  const [c] = await db.select({ id: coachees.id }).from(coachees).where(and(eq(coachees.id, coacheeId), eq(coachees.coachId, coachId))).limit(1);
  if (!c) return { asks: [], recurring: [] };
  const dec = (v: string | null) => { if (!v) return ""; try { return cipher.decrypt(v); } catch { return ""; } };
  const [gone, cks, ev, missed, cms, sess, results] = await Promise.all([
    db.select({ key: signalDismissals.key }).from(signalDismissals).where(eq(signalDismissals.coacheeId, coacheeId)),
    db.select().from(experimentCheckins).where(eq(experimentCheckins.coacheeId, coacheeId)).orderBy(desc(experimentCheckins.createdAt)),
    db.select().from(goalEvidence).where(eq(goalEvidence.coacheeId, coacheeId)).orderBy(desc(goalEvidence.observedOn)),
    db.select().from(missedItems).where(eq(missedItems.coacheeId, coacheeId)).orderBy(desc(missedItems.createdAt)),
    db.select().from(commitments).where(eq(commitments.coacheeId, coacheeId)),
    db.select({ id: sessions.id, number: sessions.number }).from(sessions).where(eq(sessions.coacheeId, coacheeId)),
    db.select().from(assessmentResults).where(eq(assessmentResults.coacheeId, coacheeId)).orderBy(desc(assessmentResults.importedAt)),
  ]);
  const dismissed = new Set(gone.map((g) => g.key));
  const num = new Map(sess.map((s) => [s.id, s.number]));
  const asks: Ask[] = [];
  const recurring: Recurring[] = [];

  // 1. What the coachee said was hard, in their own words.
  // Built on the newest check-in only, so an old difficulty never outranks what they reported last.
  const latest = cks[0];
  if (latest) {
    const when = `Check-in, ${d(latest.createdAt)}`;
    if (latest.hardEnc) asks.push({ key: `chk-hard:${latest.id}`, text: `Last time you said: “${clip(dec(latest.hardEnc))}”. What would make that easier?`, source: when });
    else if (latest.outcome === "not_yet") asks.push({ key: `chk-not:${latest.id}`, text: "You have not tried it yet. What got in the way this week?", source: when });
    else if (latest.decidedBy === "them") asks.push({ key: `chk-dec:${latest.id}`, text: "What helped you leave the decision with the team this time?", source: when });
    else if (latest.decidedBy === "me") asks.push({ key: `chk-dec:${latest.id}`, text: "You made the decision yourself this time. What pulled you in?", source: when });
    else asks.push({ key: `chk-ok:${latest.id}`, text: "What did you notice when you tried it?", source: when });
  }
  // 2. A mixed or worse result they or you recorded.
  const shaky = ev.find((e) => e.result === "mixed" || e.result === "worse");
  if (shaky) asks.push({ key: `ev:${shaky.id}`, text: `${shaky.result === "mixed" ? "A mixed result" : "A step back"} was recorded: “${clip(dec(shaky.noteEnc))}”. What is behind it?`, source: `${shaky.source || "Progress"}, ${d(shaky.observedOn)}` });
  // 3. What worked.
  const good = ev.find((e) => e.result === "better");
  if (good) asks.push({ key: `good:${good.id}`, text: `“${clip(dec(good.noteEnc))}” went well. What was different when it worked?`, source: `${good.source || "Progress"}, ${d(good.observedOn)}` });
  // 4. Carried over from an earlier debrief.
  for (const m of missed.filter((x) => !x.resolvedInSessionId).slice(0, 2)) asks.push({ key: `missed:${m.id}`, text: m.text, source: `Session ${num.get(m.sourceSessionId) ?? "?"} debrief` });
  // 5. A watch-out from a recent assessment.
  for (const r of results.slice(0, 2)) {
    const p = getAssessment(r.assessmentId);
    if (!p) continue;
    const scores = r.scores as Record<string, number>;
    const hit = p.scales.map((s) => (scores[s.id] !== undefined ? itemFor({ assessmentId: r.assessmentId, scale: s.name, score: scores[s.id]! }) : null)).find((i) => i && i.zone !== "mid" && (i.kind === "watch" || i.kind === "gap"));
    if (hit) { asks.push({ key: `as:${r.assessmentId}:${hit.scale}`, text: `${hit.scale} stands out in the ${catalogueItem(r.assessmentId)?.name ?? "assessment"}. When did that show up this month?`, source: `${catalogueItem(r.assessmentId)?.name ?? "Assessment"}, ${d(r.importedAt)}` }); break; }
  }

  // Recurring signals: the same thing at least twice.
  const hard = cks.filter((k) => k.outcome === "hard");
  if (hard.length >= 2) recurring.push({ key: "rec:hard", text: `Found hard in ${hard.length} of ${cks.length} check-ins`, sources: hard.slice(0, 4).map((k) => `Check-in ${d(k.createdAt)}`) });
  const notYet = cks.filter((k) => k.outcome === "not_yet");
  if (notYet.length >= 2) recurring.push({ key: "rec:notyet", text: `“Not yet” in ${notYet.length} check-ins`, sources: notYet.slice(0, 4).map((k) => `Check-in ${d(k.createdAt)}`) });
  const mixed = ev.filter((e) => e.result === "mixed" || e.result === "worse");
  if (mixed.length >= 2) recurring.push({ key: "rec:mixed", text: `${mixed.length} entries with a mixed or worse result`, sources: mixed.slice(0, 4).map((e) => `${e.source || "Progress"} ${d(e.observedOn)}`) });
  const byKind = new Map<string, typeof missed>();
  for (const m of missed) byKind.set(m.kind, [...(byKind.get(m.kind) ?? []), m]);
  for (const [k, list] of byKind) if (list.length >= 2) recurring.push({ key: `rec:missed:${k}`, text: `${list.length} missed ${k === "opening" ? "openings" : k === "question" ? "questions" : k === "commitment" ? "commitments" : "items"} across sessions`, sources: [...new Set(list.map((m) => `Session ${num.get(m.sourceSessionId) ?? "?"}`))].slice(0, 4) });
  const notKept = cms.filter((x) => x.status === "not_kept");
  if (notKept.length >= 2) recurring.push({ key: "rec:notkept", text: `${notKept.length} experiments not kept`, sources: notKept.slice(0, 4).map((x) => clip(x.action, 40)) });

  return { asks: asks.filter((a) => !dismissed.has(a.key)), recurring: recurring.filter((r) => !dismissed.has(r.key)) };
}

export async function dismissSignal(db: Db, coachId: string, coacheeId: string, key: string) {
  const [c] = await db.select({ id: coachees.id }).from(coachees).where(and(eq(coachees.id, coacheeId), eq(coachees.coachId, coachId))).limit(1);
  if (!c) throw new Error("Coachee not found");
  await db.insert(signalDismissals).values({ coachId, coacheeId, key: key.slice(0, 120) }).onConflictDoNothing();
}
