/**
 * Coach questioning metrics, counted by rules from the de-identified transcript. The AI is not asked to count:
 * counting is exact work, and the coach should be able to trust the numbers (rules-first).
 */
export type Seg = { speaker: "coach" | "coachee" | "unknown"; startSec: number; text: string };

export type CoachMetrics = {
  coachTalkPct: number; // share of words spoken by the coach, 0-100
  coachWords: number;
  coacheeWords: number;
  questions: number;
  openQuestions: number;
  closedQuestions: number;
  leadingQuestions: number;
  openPct: number; // of all questions, 0-100
  longestCoachTurnWords: number;
  avgCoachTurnWords: number;
  stackedQuestions: number; // turns with two or more questions in a row
};

const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
const OPEN = /^(what|how|when|where|who|which|why|tell me|describe|walk me|say more|help me understand|what's|how's)\b/i;
const CLOSED = /^(is|are|was|were|do|does|did|can|could|will|would|should|have|has|had|am|isn't|aren't|don't|didn't|won't|wouldn't|shouldn't)\b/i;
const LEADING = /(don't you think|wouldn't you|isn't it|aren't you|shouldn't you|surely|don't you agree|you should|you must|wouldn't it be better|why don't you)/i;

/** Splits a turn into sentences, keeping the question marks. */
function sentences(t: string): string[] {
  return t.split(/(?<=[.?!])\s+/).map((s) => s.trim()).filter(Boolean);
}

export function computeCoachMetrics(segs: Seg[]): CoachMetrics {
  let coachWords = 0, coacheeWords = 0, q = 0, open = 0, closed = 0, leading = 0, longest = 0, stacked = 0, coachTurns = 0;
  for (const s of segs) {
    const w = words(s.text);
    if (s.speaker === "coachee") coacheeWords += w;
    if (s.speaker !== "coach") continue;
    coachWords += w;
    coachTurns += 1;
    longest = Math.max(longest, w);
    let inTurn = 0;
    for (const sent of sentences(s.text)) {
      if (!sent.endsWith("?")) continue;
      q += 1;
      inTurn += 1;
      const body = sent.replace(/^[^A-Za-z]+/, "");
      // Leading wins: "Don't you think..." starts like a closed question but is worse than one.
      if (LEADING.test(body)) leading += 1;
      else if (OPEN.test(body)) open += 1;
      else if (CLOSED.test(body)) closed += 1;
    }
    if (inTurn >= 2) stacked += 1;
  }
  const total = coachWords + coacheeWords;
  const classified = open + closed + leading;
  return {
    coachTalkPct: total ? Math.round((coachWords / total) * 100) : 0,
    coachWords, coacheeWords,
    questions: q, openQuestions: open, closedQuestions: closed, leadingQuestions: leading,
    openPct: classified ? Math.round((open / classified) * 100) : 0,
    longestCoachTurnWords: longest,
    avgCoachTurnWords: coachTurns ? Math.round(coachWords / coachTurns) : 0,
    stackedQuestions: stacked,
  };
}

/** Plain-language read-outs, tied to thresholds a coach can see. They are prompts to reflect, not verdicts. */
export function describeMetrics(m: CoachMetrics): { label: string; value: string; note: string }[] {
  return [
    { label: "Coach talk share", value: `${m.coachTalkPct}%`, note: m.coachTalkPct > 40 ? "Above about 40%: check whether you left enough room for the coachee." : "Within a healthy range for coaching." },
    { label: "Questions asked", value: String(m.questions), note: `${m.openQuestions} open, ${m.closedQuestions} closed, ${m.leadingQuestions} leading.${m.openQuestions + m.closedQuestions + m.leadingQuestions < m.questions ? ` ${m.questions - (m.openQuestions + m.closedQuestions + m.leadingQuestions)} could not be classified.` : ""}` },
    { label: "Open questions", value: (() => { const cl = m.openQuestions + m.closedQuestions + m.leadingQuestions; return cl ? `${m.openQuestions} of ${cl} classified` : "none classified"; })(), note: (() => { const cl = m.openQuestions + m.closedQuestions + m.leadingQuestions; const un = m.questions - cl; const base = cl < 8 ? "Only a few questions could be classified, so read this as a hint, not a score." : m.openPct < 60 ? "Try turning some closed questions into 'what' or 'how' questions." : "Good use of open questions."; return un > 0 ? `${un} of ${m.questions} questions were unclassified. ${base}` : base; })() },
    { label: "Longest turn", value: `${m.longestCoachTurnWords} words`, note: m.longestCoachTurnWords > 120 ? "A long monologue. Was it needed?" : "Turns stayed short." },
    { label: "Stacked questions", value: String(m.stackedQuestions), note: m.stackedQuestions > 0 ? "Turns with several questions at once. One question, then silence, works better." : "None." },
  ];
}
