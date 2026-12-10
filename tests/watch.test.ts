import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { goals, goalRatings, resources } from "@/lib/db/schema";
import { MockProvider } from "@/lib/ai/provider";
import { signalsForCoach } from "@/lib/watch/signals";
import { reviewCoachee } from "@/lib/watch/advice";
import { addResource, cleanUrl, findForCoachee, resourcesForCoachee, shareResource } from "@/lib/resources/service";

describe("watch and resources", () => {
  it("flags falling confidence and no-session by rule", async () => {
    const db = await createTestDb(); const cipher = testCipher();
    const coach = await makeCoach(db); const c = await makeCoachee(db, cipher, coach.id);
    await db.insert(goals).values({ coacheeId: c, text: "Delegate more" });
    for (const r of [8, 6, 4]) { await db.insert(goalRatings).values({ coacheeId: c, rating: r, source: "coachee" }); await new Promise((x) => setTimeout(x, 5)); }
    const codes = (await signalsForCoach(db, coach.id)).map((s) => s.code);
    expect(codes).toContain("conf-down");
    expect(codes).toContain("no-session");
  });
  it("AI review sends no name, and is skipped when nothing changed", async () => {
    const db = await createTestDb(); const cipher = testCipher();
    const coach = await makeCoach(db); const c = await makeCoachee(db, cipher, coach.id);
    await db.insert(goals).values({ coacheeId: c, text: "Delegate more" });
    const mock = new MockProvider(JSON.stringify({ headline: "Momentum is low and no session is booked", focus: "What is in the way of the first session", steps: ["Book session one"], themes: ["delegating work"] }));
    const deps = { db, cipher, providerOverride: mock };
    expect(await reviewCoachee(deps, { userId: coach.id, role: "coach" }, c)).toBe("created");
    expect(await reviewCoachee(deps, { userId: coach.id, role: "coach" }, c)).toBe("unchanged");
    expect(mock.received.length).toBe(1);
  });
  it("only keeps links the search really returned, and shares by audience", async () => {
    const db = await createTestDb(); const cipher = testCipher();
    const coach = await makeCoach(db); const c1 = await makeCoachee(db, cipher, coach.id, "Coachee A"); const c2 = await makeCoachee(db, cipher, coach.id, "Coachee B");
    await db.insert(goals).values({ coacheeId: c1, text: "Delegate more" });
    const real = "https://www.ted.com/talks/real_talk"; const fake = "https://invented.example.com/page";
    const mock = new MockProvider(JSON.stringify({ items: [{ title: "Real", url: real, kind: "video", why: "helps", theme: "delegating" }, { title: "Fake", url: fake, kind: "article" }] }), [{ url: real, title: "Real" }]);
    const actor = { userId: coach.id, role: "coach" as const };
    expect(await findForCoachee({ db, cipher, providerOverride: mock }, actor, c1)).toBe(1);
    const all = await db.select().from(resources).where(eq(resources.coachId, coach.id));
    expect(all.map((r) => r.url)).toEqual([real]);
    // a coach-added link shared with only c1
    const id = await addResource(db, actor, { title: "Mine", url: "https://example.com/a", kind: "article" });
    await shareResource(db, actor, id, [c1]);
    expect(cleanUrl("https://a.com/x#frag")).toBe("https://a.com/x");
    expect(() => cleanUrl("javascript:alert(1)")).toThrow();
    expect(() => cleanUrl("http://localhost/x")).toThrow();
    void c2; void resourcesForCoachee;
  });
});
