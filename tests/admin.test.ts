import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach, testCipher } from "./helpers";
import { aiRequests, coachProfiles, creditLedger, user } from "@/lib/db/schema";
import { applyInviteOnOnboarding, grantCredits, hasCoachInvite, inviteCoach, listCoaches, NotAdmin, revokeCoachInvite, setSuspended } from "@/lib/admin/admin";
import { createAuth } from "@/lib/auth";
import { runAi, makeStructured } from "@/lib/ai/gateway";
import { MockProvider } from "@/lib/ai/provider";

const admin = { id: "admin-1", email: "boss@example.test" };
beforeAll(() => { process.env.ADMIN_EMAILS = "boss@example.test"; process.env.SIGNUP_ALLOWLIST = ""; process.env.BETTER_AUTH_SECRET = "test-secret-test-secret-test-secret-123"; process.env.APP_URL = "http://localhost:3000"; delete process.env.RESEND_API_KEY; });
afterEach(() => { process.env.ADMIN_EMAILS = "boss@example.test"; });

describe("administration", () => {
  it("only administrators can use admin functions", async () => {
    const db = await createTestDb();
    await expect(inviteCoach(db, { id: "x", email: "nobody@example.test" }, "a@example.test")).rejects.toThrow(NotAdmin);
    await expect(listCoaches(db, { email: "nobody@example.test" })).rejects.toThrow(NotAdmin);
  });

  it("an invited email can sign up, starting credits are applied once, revoked invites cannot sign up", async () => {
    const db = await createTestDb();
    const auth = createAuth(db);
    await expect(auth.api.signUpEmail({ body: { email: "new@example.test", password: "a-long-enough-password", name: "N" } })).rejects.toThrow();
    await inviteCoach(db, admin, "New@Example.test", 25);
    expect(await hasCoachInvite(db, "new@example.test")).toBe(true);
    const r = await auth.api.signUpEmail({ body: { email: "new@example.test", password: "a-long-enough-password", name: "N" } });
    await db.insert(coachProfiles).values({ userId: r.user.id, registrationAcceptedAt: new Date() });
    expect(await applyInviteOnOnboarding(db, r.user.id, "new@example.test")).toBe(25);
    expect(await applyInviteOnOnboarding(db, r.user.id, "new@example.test")).toBe(0);
    const [p] = await db.select().from(coachProfiles).where(eq(coachProfiles.userId, r.user.id));
    expect(p!.creditsBalance).toBe(25);
    await inviteCoach(db, admin, "later@example.test");
    await revokeCoachInvite(db, admin, "later@example.test");
    await expect(auth.api.signUpEmail({ body: { email: "later@example.test", password: "a-long-enough-password", name: "L" } })).rejects.toThrow();
  });

  it("adjusts credits with a reason, a ledger entry, and never below zero", async () => {
    const db = await createTestDb();
    const c = await makeCoach(db, { credits: 10 });
    await grantCredits(db, admin, c.id, 50, "Pilot top-up");
    const [p] = await db.select().from(coachProfiles).where(eq(coachProfiles.userId, c.id));
    expect(p!.creditsBalance).toBe(60);
    expect((await db.select().from(creditLedger))[0]).toMatchObject({ delta: 50, reason: "Pilot top-up", byUser: admin.id });
    await expect(grantCredits(db, admin, c.id, -100, "x")).rejects.toThrow(/below zero/);
    await expect(grantCredits(db, admin, c.id, 5, " ")).rejects.toThrow(/reason/);
    await expect(grantCredits(db, admin, c.id, 0, "x")).rejects.toThrow();
  });

  it("reports usage as counts only, and a suspended coach cannot call the AI", async () => {
    const db = await createTestDb();
    const cipher = testCipher();
    const c = await makeCoach(db, { credits: 20 });
    const run = () => runAi({ db, cipher, coachId: c.id, purpose: "briefing", instruction: "x", providerOverride: new MockProvider("{}") }, { class: "structured_labels", payload: makeStructured({ a: 1 }, []) });
    await run();
    const rows = await listCoaches(db, admin);
    const mine = rows.find((r) => r.id === c.id)!;
    expect(mine.aiRequests).toBe(1);
    expect(mine.creditsUsed).toBeGreaterThan(0);
    expect(Object.keys(mine)).not.toContain("transcript");
    await setSuspended(db, admin, c.id, true);
    await expect(run()).rejects.toThrow(/suspended/);
    await setSuspended(db, admin, c.id, false);
    await run();
    expect((await db.select().from(aiRequests)).length).toBe(2);
  });

  it("an admin cannot suspend themselves", async () => {
    const db = await createTestDb();
    await expect(setSuspended(db, admin, admin.id, true)).rejects.toThrow(/yourself/);
  });
});
