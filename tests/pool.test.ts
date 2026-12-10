import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach } from "./helpers";
import { coachProfiles, organisations, user } from "@/lib/db/schema";
import { createOrganisation, inviteMember } from "@/lib/team/service";
import { poolOrgFor, chargePool } from "@/lib/team/pool";
import { startCheckout } from "@/lib/billing/billing";

process.env.ADMIN_EMAILS = "boss@example.test";
const admin = { id: "admin-1", email: "boss@example.test" };

async function setup() {
  const db = await createTestDb();
  const owner = await makeCoach(db); const member = await makeCoach(db); const outsider = await makeCoach(db);
  const [o] = await db.select({ email: user.email }).from(user).where(eq(user.id, owner.id));
  const [m] = await db.select({ email: user.email }).from(user).where(eq(user.id, member.id));
  const orgId = await createOrganisation(db, admin, "Team", o!.email, 3);
  const org = { id: orgId };
  await inviteMember(db, { id: owner.id, email: o!.email }, orgId, m!.email);
  return { db, owner, member, outsider, org, ownerEmail: o!.email };
}

describe("team credit pool", () => {
  it("members draw from the pool, outsiders and an empty pool do not", async () => {
    const { db, member, outsider, org } = await setup();
    expect(await poolOrgFor(db, member.id, 5)).toBeNull();
    await db.update(organisations).set({ creditsPool: 12 }).where(eq(organisations.id, org.id));
    expect(await poolOrgFor(db, member.id, 5)).toBe(org.id);
    expect(await poolOrgFor(db, outsider.id, 5)).toBeNull();
    expect(await chargePool(db, org.id, 5)).toBe(true);
    expect(await chargePool(db, org.id, 5)).toBe(true);
    expect(await chargePool(db, org.id, 5)).toBe(false); // 2 left, never goes negative
    const [row] = await db.select().from(organisations).where(eq(organisations.id, org.id));
    expect(row!.creditsPool).toBe(2);
  });
  it("only the team owner can buy credits for the pool", async () => {
    const { db, member, owner, org } = await setup();
    const paypal = { createOrder: async () => ({ orderId: "o1", approveUrl: "https://x" }), captureOrder: async () => ({ status: "COMPLETED", currency: "USD", amountMinor: 0, captureId: "c" }) } as never;
    const pack = (await import("@/lib/billing/packs")).packs()[0]!.id;
    await expect(startCheckout(db, paypal, { userId: member.id, role: "coach" } as never, pack, "https://app", org.id)).rejects.toThrow(/team owner/);
    await expect(startCheckout(db, paypal, { userId: owner.id, role: "coach" } as never, pack, "https://app", org.id)).resolves.toBeTruthy();
    void coachProfiles;
  });
});
