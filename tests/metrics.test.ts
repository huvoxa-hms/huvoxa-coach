import { describe, expect, it } from "vitest";
import { computeCoachMetrics } from "@/lib/pipeline/metrics";

const seg = (speaker: "coach" | "coachee", text: string, startSec = 0) => ({ speaker, text, startSec });

describe("coach questioning metrics", () => {
  it("counts talk share, open, closed and leading questions", () => {
    const m = computeCoachMetrics([
      seg("coach", "What would you like to get from today? Is that the main thing?"),
      seg("coachee", "I want to handle my manager better and stop avoiding the hard conversations with the team."),
      seg("coach", "Don't you think you should just tell him?"),
      seg("coach", "How did that feel when it happened?"),
    ]);
    expect(m.questions).toBe(4);
    expect(m.openQuestions).toBe(2);
    expect(m.closedQuestions).toBe(1);
    expect(m.leadingQuestions).toBe(1);
    expect(m.openPct).toBe(50);
    expect(m.stackedQuestions).toBe(1);
    expect(m.coachTalkPct).toBeGreaterThan(0);
    expect(m.coachTalkPct + Math.round((m.coacheeWords / (m.coachWords + m.coacheeWords)) * 100)).toBeGreaterThanOrEqual(99);
  });
  it("handles an empty transcript", () => {
    const m = computeCoachMetrics([]);
    expect(m.coachTalkPct).toBe(0);
    expect(m.questions).toBe(0);
    expect(m.openPct).toBe(0);
  });
  it("finds the longest coach turn and ignores coachee questions", () => {
    const long = Array(130).fill("word").join(" ");
    const m = computeCoachMetrics([seg("coach", long), seg("coachee", "Why is that a problem?")]);
    expect(m.longestCoachTurnWords).toBe(130);
    expect(m.questions).toBe(0);
  });
});
