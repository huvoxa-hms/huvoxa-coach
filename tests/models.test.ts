import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { coachees, sessions } from "@/lib/db/schema";
import { COACHING_MODELS, getModel, lensFor } from "@/lib/model/coaching-models";
import { LAYERS } from "@/lib/model/layers";
import { buildBriefing } from "@/lib/pipeline/briefing";
import { NotAdmin, listFrameworkRequests, setFrameworkRequestStatus } from "@/lib/admin/admin";
import { requestFramework } from "@/lib/library/assessments";

beforeAll(() => { process.env.ADMIN_EMAILS = "boss@example.test"; });
const admin = { id: "admin-1", email: "boss@example.test" };

describe("coaching models", () => {
  it("every stage maps to a real layer and has prompts", () => {
    for (const m of COACHING_MODELS) for (const s of m.stages) { expect(LAYERS).toContain(s.layer); expect(s.prompts.length).toBeGreaterThan(0); }
  });
  it("GROW has the four stages and no stage for the transfer layer", () => {
    expect(getModel("grow").stages.map((s) => s.label)).toEqual(["Goal", "Reality", "Options", "Will"]);
    expect(lensFor("grow", "transfer")?.stages).toEqual([]);
    expect(lensFor("grow", "change")?.stages.map((s) => s.label)).toEqual(["Options", "Will"]);
  });
  it("the default model adds no lens, and an unknown id falls back to it", () => {
    expect(lensFor("huvoxa", "change")).toBeNull();
    expect(getModel("nonsense").id).toBe("huvoxa");
  });
  it("the briefing carries the lens for the coachee's model", async () => {
    const db = await createTestDb();
    const coach = await makeCoach(db);
    const cid = await makeCoachee(db, testCipher(), coach.id);
    const [s] = await db.insert(sessions).values({ coachId: coach.id, coacheeId: cid, number: 1 }).returning();
    expect((await buildBriefing(db, coach.id, s!.id)).modelLens).toBeNull();
    await db.update(coachees).set({ coachingModel: "grow" }).where(eq(coachees.id, cid));
    const b = await buildBriefing(db, coach.id, s!.id);
    expect(b.modelLens?.model).toBe("GROW");
  });
});

describe("framework requests (admin)", () => {
  it("admin lists and updates requests; others cannot", async () => {
    const db = await createTestDb();
    const coach = await makeCoach(db);
    await requestFramework(db, coach.actor, { toolName: "DISC", note: "Please add" });
    const list = await listFrameworkRequests(db, admin);
    expect(list).toHaveLength(1);
    expect(list[0]!.status).toBe("open");
    await setFrameworkRequestStatus(db, admin, list[0]!.id, "in_progress");
    expect((await listFrameworkRequests(db, admin))[0]!.status).toBe("in_progress");
    await expect(setFrameworkRequestStatus(db, admin, list[0]!.id, "bogus")).rejects.toThrow(/status/);
    await expect(listFrameworkRequests(db, { email: "x@example.test" })).rejects.toThrow(NotAdmin);
  });
});
