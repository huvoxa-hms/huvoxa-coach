import { describe, expect, it } from "vitest";
import { createTestDb, makeCoach, testCipher } from "./helpers";
import { coachees } from "@/lib/db/schema";
import { ALL_ITEMS, DERAILERS, GROUPS, ITEM_COUNT } from "@/lib/hds360/items";
import { classify, scoreRound } from "@/lib/hds360/score";
import { addRater, closeRound, createRound, listRounds, openRater, roundReport, submitRater } from "@/lib/hds360/service";
import { confirmLicence, importAssessment } from "@/lib/assessments/import";
import { hoganHds } from "@/lib/assessments/registry";

const answersAll = (v: number) => Object.fromEntries(ALL_ITEMS.map((i) => [i.key, v]));

describe("hds360 content and scoring", () => {
  it("has 11 scales of 5 items and every scale exists in the HDS plugin", () => {
    expect(ITEM_COUNT).toBe(55);
    expect(DERAILERS.length).toBe(11);
    for (const d of DERAILERS) { expect(d.items.length).toBe(5); expect(hoganHds.scales.map((x) => x.id)).toContain(d.scale.toLowerCase()); expect(d.actions.length).toBeGreaterThanOrEqual(3); }
  });
  it("classifies the four quadrants at the thresholds", () => {
    expect(classify(30, 4)).toBe("blind");
    expect(classify(78, 3.6)).toBe("acknowledged");
    expect(classify(70, 1.9)).toBe("selfCritical");
    expect(classify(20, 1)).toBe("none");
    expect(classify(65, 3.5)).toBe("acknowledged"); // thresholds are inclusive
  });
  it("hides a group with too few raters and does not count it", () => {
    const self = Object.fromEntries(DERAILERS.map((d) => [d.scale.toLowerCase(), 30]));
    const r = scoreRound([
      { group: "line", answers: answersAll(5) },
      { group: "peer", answers: answersAll(1) }, { group: "peer", answers: answersAll(1) }, // only two peers: below the minimum
    ], self);
    expect(r.counts.peer.shown).toBe(false);
    expect(r.derailers[0]!.groups.peer).toBeNull();
    expect(r.derailers[0]!.others).toBe(5); // line manager only
    expect(r.derailers[0]!.status).toBe("blind");
  });
});

describe("hds360 flow", () => {
  it("coach starts a round, raters answer by link once, report compares with the imported HDS", async () => {
    const db = await createTestDb(); const cipher = testCipher(); const coach = await makeCoach(db);
    const [c] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee A" }).returning();
    await confirmLicence(db, coach.id, "hogan-hds");
    await importAssessment(db, coach.id, c!.id, "hogan-hds", "scale,score\n" + hoganHds.scales.map((s) => `${s.name},30`).join("\n"));
    const rid = await createRound(db, coach.actor, c!.id, "Round 1");
    for (const g of ["line", "peer", "peer", "peer"]) await addRater(db, cipher, coach.actor, c!.id, rid, g, "");
    const rounds = await listRounds(db, cipher, coach.actor, c!.id);
    const tokens = rounds[0]!.raters.map((r) => r.token!);
    expect(await openRater(db, "nope")).toBeNull();
    await expect(submitRater(db, tokens[0]!, { "Excitable.0": 3 })).rejects.toThrow(/every statement/);
    for (const t of tokens) await submitRater(db, t, answersAll(5));
    await expect(submitRater(db, tokens[0]!, answersAll(5))).rejects.toThrow();
    const rep = await roundReport(db, cipher, coach.actor, c!.id, rid);
    expect(rep.result.counts.peer.shown).toBe(true);
    expect(rep.result.counts.direct.shown).toBe(false);
    expect(rep.result.summary.blind).toBe(11);
    await closeRound(db, coach.actor, c!.id, rid);
    await expect(addRater(db, cipher, coach.actor, c!.id, rid, "peer", "")).rejects.toThrow(/closed/);
    expect(GROUPS.length).toBe(3);
  });
  it("another coach cannot open the round", async () => {
    const db = await createTestDb(); const coach = await makeCoach(db); const other = await makeCoach(db);
    const [c] = await db.insert(coachees).values({ coachId: coach.id, label: "Coachee A" }).returning();
    const rid = await createRound(db, coach.actor, c!.id, "R");
    await expect(roundReport(db, testCipher(), other.actor, c!.id, rid)).rejects.toThrow();
  });
});
