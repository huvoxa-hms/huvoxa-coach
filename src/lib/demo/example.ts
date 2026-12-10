import { and, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import {
  coacheeNotes, coacheeTips, coachees, commitments, consents, debriefs, deidRuns, experimentCheckins, goals, missedItems, questions, sessions, transcripts,
} from "@/lib/db/schema";
import type { Cipher } from "@/lib/security/crypto";
import { sha256Hex } from "@/lib/security/crypto";
import type { Actor } from "@/lib/security/access";
import { addVaultEntity } from "@/lib/privacy/vault";
import { confirmLicence, importAssessment } from "@/lib/assessments/import";
import { SEED_QUESTIONS } from "@/lib/model/seed-questions";
import { CONSENT_FORM_VERSION, CONSENT_TEXT } from "@/lib/pipeline/consent";
import { buildBriefing } from "@/lib/pipeline/briefing";
import { computeCoachMetrics, type Seg } from "@/lib/pipeline/metrics";
import { audit } from "@/lib/security/audit";

/**
 * Example coachee. Fictional person, fictional company, invented sample scores: nothing here is real or comes from a
 * publisher. It is built through the same tables the live flow writes to, so every screen can be seen filled in.
 * The coachee is marked status "example" so it can be removed in one click and never mixes with real work.
 */
export const EXAMPLE_STATUS = "example";

const HDS = { Excitable: 34, Skeptical: 61, Cautious: 79, Reserved: 45, Leisurely: 52, Bold: 31, Mischievous: 38, Colorful: 27, Imaginative: 40, Diligent: 88, Dutiful: 57 };
const MVPI = { Aesthetic: 22, Affiliation: 48, Altruistic: 64, Commercial: 71, Hedonistic: 18, Power: 58, Recognition: 35, Science: 66, Security: 84, Tradition: 77 };
const csv = (o: Record<string, number>) => "scale,score\n" + Object.entries(o).map(([k, v]) => `${k},${v}`).join("\n");

type Line = [speaker: "coach" | "coachee", sec: number, text: string];

const T1: Line[] = [
  ["coach", 0, "Thank you for making the time, Coachee A. Before we start, what would make today useful for you?"],
  ["coachee", 18, "I want to understand why I keep stepping into my team's work. Everyone tells me I should delegate."],
  ["coach", 52, "What do you notice happens just before you step in?"],
  ["coachee", 70, "A number looks wrong, and I feel a knot in my stomach. I cannot watch it go badly."],
  ["coach", 118, "Tell me about the last time the close went badly."],
  ["coachee", 140, "Two years ago a mistake reached Sponsor B. I had to explain it to the board at Company X."],
  ["coach", 205, "What does that say about what you are protecting?"],
  ["coachee", 224, "My name. And the team, if I am honest."],
  ["coach", 300, "Would it help to agree how we work together, and what you want from me?"],
  ["coachee", 322, "Yes. Be direct with me, and do not let me hide behind the numbers."],
];
const T2: Line[] = [
  ["coach", 0, "How did the week go, Coachee A?"],
  ["coachee", 14, "Better than I expected. I let Team member 1 lead the review and I only asked questions."],
  ["coach", 60, "What was different about asking instead of fixing?"],
  ["coachee", 85, "I heard how they think. I always assumed they were guessing."],
  ["coach", 140, "Your high Diligent score says you check everything twice. How does that show up for you?"],
  ["coachee", 170, "I redo work I have already approved. It is exhausting, and my team can see it."],
  ["coach", 250, "What would you like to try before our next session?"],
  ["coachee", 275, "Let Team member 1 run the month-end close. I will stay out of it for the first three days."],
  ["coach", 340, "What will you do if a number looks wrong?"],
  ["coachee", 360, "I will probably want to step in. I will try to ask one question first."],
];
const T3: Line[] = [
  ["coach", 0, "Coachee A, last time you committed to letting Team member 1 run the close at Company X. How did it go?"],
  ["coachee", 20, "I stepped in again on day two. The numbers were wrong and I could not watch. Sponsor B expects zero errors."],
  ["coach", 95, "What did stepping in cost you and the team?"],
  ["coachee", 118, "Team member 1 stopped asking. I took the work back and I am angry at myself."],
  ["coachee", 190, "I just can't trust the numbers when I'm not in the room."],
  ["coach", 205, "So let's make the experiment concrete. If a number looks wrong on day two, what will you do first?"],
  ["coachee", 240, "Ask Team member 1 one question before I touch anything."],
  ["coach", 300, "And if that does not work?"],
  ["coachee", 320, "I will call you before I intervene."],
  ["coach", 600, "How is the pressure at home affecting this?"],
  ["coachee", 640, "My father was the same. He checked everything. I think I learnt it from him."],
  ["coach", 700, "Let's come back to that another time. For now, what is the one thing you are taking away?"],
  ["coachee", 1872, "Some weeks I feel I can't keep going like this."],
];

const toSegs = (t: Line[]): Seg[] => t.map(([speaker, startSec, text]) => ({ speaker, startSec, text }));

type Plan = {
  daysAgo: number;
  lines: Line[];
  coverage: { relationship: number; insight: number; change: number; transfer: number };
  layer: "relationship" | "insight" | "change" | "transfer";
  summary: string;
  goalQuality: { specific: string; observable: string; owned: string; tied_to_moment: string };
  wentWell: string[];
  improve: string[];
  missed: { quote: string; why: string; suggested_question: string }[];
  boundary: { quote: string; note: string; suggested_step: string }[];
  risk: { quote: string; note: string }[];
  nextFocus: string[];
};

const PLANS: Plan[] = [
  {
    daysAgo: 21, lines: T1, layer: "relationship", coverage: { relationship: 52, insight: 33, change: 10, transfer: 5 },
    summary: "First working session. Coachee A described stepping into her team's work and traced it to a past mistake that reached the sponsor. You agreed how you would work together.",
    goalQuality: { specific: "partly", observable: "no", owned: "yes", tied_to_moment: "no" },
    wentWell: ["You asked what would make the session useful before starting.", "You contracted on how to work together."],
    improve: ["The goal is still general. Ask for one observable behaviour and a moment when it happens."],
    missed: [{ quote: "My name. And the team, if I am honest.", why: "She named what she is protecting and the conversation moved on.", suggested_question: "What would it mean for your name if the team made a mistake?" }],
    boundary: [], risk: [],
    nextFocus: ["Agree one specific goal with evidence of success.", "Explore what she is protecting."],
  },
  {
    daysAgo: 14, lines: T2, layer: "insight", coverage: { relationship: 18, insight: 46, change: 30, transfer: 6 },
    summary: "She tried asking questions instead of fixing, and noticed how her team thinks. You linked her high Diligent score to redoing approved work, and she agreed an experiment.",
    goalQuality: { specific: "yes", observable: "yes", owned: "yes", tied_to_moment: "partly" },
    wentWell: ["You connected the assessment data to something she described in her own words.", "She chose the experiment herself."],
    improve: ["You offered the Diligent link before she had tried to name the pattern. Ask first."],
    missed: [{ quote: "I redo work I have already approved. It is exhausting, and my team can see it.", why: "She said her team can see it, and you did not ask what they see.", suggested_question: "What do you think your team sees when you redo approved work?" }],
    boundary: [], risk: [],
    nextFocus: ["Turn the experiment into a trigger, an action and a fallback.", "Check how she did on day two."],
  },
  {
    daysAgo: 7, lines: T3, layer: "change", coverage: { relationship: 14, insight: 22, change: 56, transfer: 8 },
    summary: "She stepped in again on day two of the close because the numbers looked wrong. She sees that it cost the team's initiative. She agreed a new experiment with a trigger and a fallback.",
    goalQuality: { specific: "yes", observable: "yes", owned: "yes", tied_to_moment: "partly" },
    wentWell: ["You made the experiment concrete and held it to a trigger and a fallback."],
    improve: ["You answered her openings with a plan. Stay with one opening for two more questions before moving on.", "You moved into her relationship with her father without contracting for it."],
    missed: [{ quote: "I just can't trust the numbers when I'm not in the room.", why: "She opened the door to what trust means to her. You moved to the plan.", suggested_question: "What would have to be true for you to trust them?" }],
    boundary: [{ quote: "My father was the same. He checked everything. I think I learnt it from him.", note: "The conversation moved toward family history.", suggested_step: "contract" }],
    risk: [{ quote: "Some weeks I feel I can't keep going like this.", note: "This may be a wellbeing signal, or may be about workload." }],
    nextFocus: ["Explore what trust means to her before planning.", "Ask the two questions that were missed.", "Review how the day-two experiment went."],
  },
];

export async function loadExampleCoachee(db: Db, cipher: Cipher, actor: Actor): Promise<string> {
  // The question library is shared. Add the starter questions if the database has never been seeded.
  for (const q of SEED_QUESTIONS) {
    const [exists] = await db.select({ id: questions.id }).from(questions).where(and(eq(questions.seed, true), eq(questions.text, q.text))).limit(1);
    if (!exists) await db.insert(questions).values({ ...q, seed: true });
  }

  const existing = await db.select({ label: coachees.label, status: coachees.status }).from(coachees).where(eq(coachees.coachId, actor.userId));
  if (existing.some((e) => e.status === EXAMPLE_STATUS)) throw new Error("The example coachee is already loaded");
  const label = `Coachee ${"ABCDEFGHIJKLMNOPQRSTUVWXYZ"[existing.length] ?? existing.length + 1}`;
  const now = Date.now();
  const days = (n: number) => new Date(now - n * 86_400_000);

  const [c] = await db.insert(coachees).values({
    coachId: actor.userId, label, status: EXAMPLE_STATUS, contractAgreedAt: days(21), driversExploredAt: days(14), createdAt: days(22),
  }).returning();
  const id = c!.id;
  await addVaultEntity(db, cipher, id, { kind: "person", value: "Thandi Nkosi (example)", label });
  await addVaultEntity(db, cipher, id, { kind: "person", value: "Anna van Rooyen", label: "Sponsor B" });
  await addVaultEntity(db, cipher, id, { kind: "person", value: "Sipho Dlamini", label: "Team member 1" });
  await addVaultEntity(db, cipher, id, { kind: "organisation", value: "Meridian Foods", label: "Company X" });
  await addVaultEntity(db, cipher, id, { kind: "role", value: "Group Finance Director", label: "Role 1" });

  await db.insert(goals).values({
    coacheeId: id, text: "Let the team own the month-end close without stepping in.",
    evidenceBehaviour: "No takeover in the first three days of the close.",
    evidencePerception: "The team says the decisions are theirs.",
    evidenceImpact: "Close in six days, not eight.",
    createdAt: days(14),
  });

  // Assessments: sample scores only, entered through the same licence-confirmed import as real ones.
  for (const [aid, data] of [["hogan-hds", HDS], ["hogan-mvpi", MVPI]] as const) {
    await confirmLicence(db, actor.userId, aid);
    await importAssessment(db, actor.userId, id, aid, csv(data));
  }

  const qs = await db.select().from(questions).where(and(eq(questions.layer, "change"), eq(questions.active, true)));
  const picked = qs.slice(0, 4);

  const sessionIds: string[] = [];
  let n = 0;
  for (const p of PLANS) {
    n++;
    const segs = toSegs(p.lines);
    const [cons] = await db.insert(consents).values({
      coacheeId: id, coachId: actor.userId, kind: "recording", formVersion: CONSENT_FORM_VERSION, method: "in_room",
      textHash: sha256Hex(CONSENT_TEXT), grantedAt: days(p.daysAgo),
    }).returning();
    const [s] = await db.insert(sessions).values({
      coachId: actor.userId, coacheeId: id, number: n, status: "analysed", currentLayer: p.layer, consentId: cons!.id,
      startedAt: days(p.daysAgo), endedAt: new Date(days(p.daysAgo).getTime() + 55 * 60_000), createdAt: days(p.daysAgo + 1),
      liveTags: n === 3 ? [{ atSeconds: 205, tag: "Commitment made" }, { atSeconds: 640, tag: "Personal topic" }] : [],
    }).returning();
    sessionIds.push(s!.id);
    await db.insert(transcripts).values({ sessionId: s!.id, rawEnc: null, rawPurgedAt: days(p.daysAgo), segments: segs, speakerLabelsConfirmed: true, createdAt: days(p.daysAgo) });
    await db.insert(deidRuns).values({ sessionId: s!.id, status: "approved", draftEnc: null, outputHash: sha256Hex(`example-${n}`), replacements: 5 + n, flaggedForReview: [], approvedBy: actor.userId, approvedAt: days(p.daysAgo), createdAt: days(p.daysAgo) });

    const asked = n === 3 ? new Set([0, 2]) : new Set<number>();
    const questionCoverage = n === 3 ? picked.map((q, i) => ({ questionId: q.id, asked: asked.has(i), evidenceQuote: asked.has(i) ? "What did stepping in cost you and the team?" : null, verified: asked.has(i) ? true : null })) : [];
    const check = (t: string) => ({ quote: t, verified: true });
    await db.insert(debriefs).values({
      sessionId: s!.id, summary: p.summary, layerCoverage: p.coverage, questionCoverage,
      missedOpportunities: p.missed.map((m) => ({ ...m, verified: true })),
      goalQuality: p.goalQuality as never, coachFeedback: { went_well: p.wentWell, improve: p.improve },
      boundaryFlags: p.boundary.map((b) => ({ ...b, ...check(b.quote) })),
      riskFlags: p.risk.map((r) => ({ ...r, ...check(r.quote) })),
      nextFocus: p.nextFocus, coachMetrics: computeCoachMetrics(segs), createdAt: days(p.daysAgo),
    });
    // What was missed becomes the first item in the next briefing.
    for (const m of p.missed) await db.insert(missedItems).values({ coacheeId: id, sourceSessionId: s!.id, kind: "opening", text: m.suggested_question, createdAt: days(p.daysAgo) });
    if (n === 3) for (const [i, q] of picked.entries()) if (!asked.has(i)) await db.insert(missedItems).values({ coacheeId: id, sourceSessionId: s!.id, kind: "question", text: q.text, createdAt: days(p.daysAgo) });
  }

  // Experiments and commitments.
  const [done] = await db.insert(commitments).values({ coacheeId: id, sessionId: sessionIds[1]!, trigger: "Every Monday", action: "Weekly check-in with Team member 1", fallback: null, status: "done", createdAt: days(14) }).returning();
  const [kept] = await db.insert(commitments).values({ coacheeId: id, sessionId: sessionIds[2]!, trigger: "A number looks wrong on day two of the close", action: "Ask Team member 1 one question before touching it", fallback: "Call the coach before intervening", dueOn: days(-21), createdAt: days(7) }).returning();
  void done;
  await db.insert(experimentCheckins).values({ commitmentId: kept!.id, coacheeId: id, outcome: "hard", createdAt: days(3) });

  // Coachee app: a shared reflection, a topic for next time, and an approved tip released to the coachee.
  await db.insert(coacheeNotes).values([
    { coacheeId: id, kind: "reflection", textEnc: cipher.encrypt("After the budget meeting I noticed I wanted to take over again. I counted to five and asked Team member 1 what they thought first."), sharedAt: days(2), createdAt: days(2) },
    { coacheeId: id, kind: "topic", textEnc: cipher.encrypt("I want to talk about what trust means to me before we plan the next close."), sharedAt: days(1), createdAt: days(1) },
    { coacheeId: id, kind: "note", textEnc: cipher.encrypt("A private thought about my father and checking everything. Not for sharing yet."), sharedAt: null, createdAt: days(1) },
  ]);
  await db.insert(coacheeTips).values({
    coacheeId: id, coachId: actor.userId, sessionId: sessionIds[2]!, kind: "tip",
    textEnc: cipher.encrypt("Before day two of the close, write down the one question you will ask if a number looks wrong. Having it ready makes it easier to ask than to fix."),
    releaseOn: days(0), approvedAt: days(1), createdAt: days(1),
  });

  // The next session: planned for tomorrow at two, with its briefing already prepared from everything above.
  const [next] = await db.insert(sessions).values({ coachId: actor.userId, coacheeId: id, number: 4, status: "planned", scheduledAt: new Date(now + 86_400_000) }).returning();
  await buildBriefing(db, actor.userId, next!.id);

  await audit(db, { actorId: actor.userId, action: "example.loaded", entity: "coachee", entityId: id, coacheeId: id });
  return id;
}
