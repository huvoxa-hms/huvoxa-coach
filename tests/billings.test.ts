import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { billable, createInvoice, getInvoice, markPaid, saveInvoiceTo, saveProfile, setBillable, statementText, EMPTY_PROFILE } from "@/lib/billings/service";
import { sessions } from "@/lib/db/schema";

const cipher = testCipher();
async function world() {
  const db = await createTestDb(); const coach = await makeCoach(db); const cid = await makeCoachee(db, cipher, coach.id);
  const ss = [];
  for (const n of [1, 2]) { const [s] = await db.insert(sessions).values({ coachId: coach.id, coacheeId: cid, number: n, status: "notes_only" }).returning(); ss.push(s!); }
  await saveProfile(db, cipher, coach.actor, { currency: "aed", prefix: "DVW", data: { ...EMPTY_PROFILE, businessName: "Debri Coaching", askFields: ["Purchase order"] } });
  await saveInvoiceTo(db, cipher, coach.actor, cid, { name: "Acme LLC", details: "Dubai", email: "ap@acme.test", tax: "123" });
  return { db, coach, cid, ss };
}

describe("billings", () => {
  it("lists billable sessions, marks paid, and builds a statement", async () => {
    const w = await world();
    await setBillable(w.db, w.coach.actor, w.ss[0]!.id, true, 500);
    await setBillable(w.db, w.coach.actor, w.ss[1]!.id, true, 250.5);
    await markPaid(w.db, w.coach.actor, [w.ss[0]!.id], true);
    const rows = await billable(w.db, w.coach.actor, { coacheeId: w.cid });
    expect(rows.map((r) => r.amountCents)).toEqual([50000, 25050]);
    const t = statementText("Acme", rows, "AED", "Dec");
    expect(t).toContain("Outstanding: AED 250.50");
  });
  it("creates a numbered invoice, requires ask-each-time fields, and locks the sessions", async () => {
    const w = await world();
    for (const s of w.ss) await setBillable(w.db, w.coach.actor, s.id, true, 100);
    const ids = w.ss.map((s) => s.id);
    await expect(createInvoice(w.db, cipher, w.coach.actor, { coacheeId: w.cid, sessionIds: ids, asked: [] })).rejects.toThrow(/Purchase order/);
    const id = await createInvoice(w.db, cipher, w.coach.actor, { coacheeId: w.cid, sessionIds: ids, asked: [{ label: "Purchase order", value: "PO-9" }] });
    const { snap } = await getInvoice(w.db, cipher, w.coach.actor, id);
    expect(snap.number).toBe("DVW-0001"); expect(snap.totalCents).toBe(20000); expect(snap.to.name).toBe("Acme LLC");
    await expect(createInvoice(w.db, cipher, w.coach.actor, { coacheeId: w.cid, sessionIds: ids, asked: [{ label: "Purchase order", value: "x" }] })).rejects.toThrow(/already/);
    await expect(setBillable(w.db, w.coach.actor, ids[0]!, false, null)).rejects.toThrow(/already/);
    void eq;
  });
  it("another coach cannot see or invoice them", async () => {
    const w = await world();
    await setBillable(w.db, w.coach.actor, w.ss[0]!.id, true, 100);
    const other = await makeCoach(w.db);
    await expect(setBillable(w.db, other.actor, w.ss[0]!.id, false, null)).rejects.toThrow();
    expect(await billable(w.db, other.actor)).toHaveLength(0);
  });
});
