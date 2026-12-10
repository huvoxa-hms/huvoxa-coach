import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach } from "./helpers";
import { coachees, user, coachInvites } from "@/lib/db/schema";
import { createOrganisation, inviteMember, listOrganisations, orgsForEmail, removeMember, setSeatLimit, teamOverview } from "@/lib/team/service";
import { createFramework, listFrameworks } from "@/lib/competencies/service";

beforeAll(() => { process.env.ADMIN_EMAILS = "boss@example.test"; });
const admin = { id: "admin-1", email: "boss@example.test" };
const emailOf = async (db: Awaited<ReturnType<typeof createTestDb>>, id: string) => (await db.select({ e: user.email }).from(user).where(eq(user.id, id)))[0]!.e;

describe("team plans", () => {
  it("only an administrator creates teams", async () => {
    const db = await createTestDb();
    await expect(createOrganisation(db, { id: "x", email: "nobody@example.test" }, "T", "o@example.test", 3)).rejects.toThrow(/Administrators/);
    await expect(createOrganisation(db, admin, "T", "not-an-email", 3)).rejects.toThrow();
    await expect(createOrganisation(db, admin, "T", "o@example.test", 0)).rejects.toThrow();
  });
  it("owner invites within the seat limit; invites allow sign-up; removing frees a seat", async () => {
    const db = await createTestDb();
    const owner = await makeCoach(db); const ownerEmail = await emailOf(db, owner.id);
    const org = await createOrganisation(db, admin, "Practice", ownerEmail, 2);
    const me = { id: owner.id, email: ownerEmail };
    await inviteMember(db, me, org, "second@example.test");
    expect((await db.select().from(coachInvites).where(eq(coachInvites.email, "second@example.test"))).length).toBe(1);
    await expect(inviteMember(db, me, org, "third@example.test")).rejects.toThrow(/seats are in use/);
    await expect(inviteMember(db, me, org, "second@example.test")).rejects.toThrow(/already/);
    await removeMember(db, me, org, "second@example.test");
    await inviteMember(db, me, org, "third@example.test");
    await expect(removeMember(db, me, org, ownerEmail)).rejects.toThrow(/owner/);
    await expect(setSeatLimit(db, admin, org, 1)).rejects.toThrow(/in use/);
    expect((await listOrganisations(db, admin))[0]!.used).toBe(2);
  });
  it("members and strangers cannot manage the team; the owner sees counts and no coachee labels", async () => {
    const db = await createTestDb();
    const owner = await makeCoach(db); const member = await makeCoach(db);
    const oe = await emailOf(db, owner.id), me = await emailOf(db, member.id);
    const org = await createOrganisation(db, admin, "Practice", oe, 5);
    await inviteMember(db, { id: owner.id, email: oe }, org, me);
    await expect(inviteMember(db, { id: member.id, email: me }, org, "x@example.test")).rejects.toThrow(/owner/);
    await db.insert(coachees).values([{ coachId: member.id, label: "Secret Coachee One" }, { coachId: member.id, label: "Secret Coachee Two" }]);
    const t = await teamOverview(db, { id: owner.id, email: oe }, org);
    const row = t.members.find((m) => m.email === me)!;
    expect(row.coachees).toBe(2);
    expect(JSON.stringify(t)).not.toMatch(/Secret Coachee/);
    await expect(teamOverview(db, { id: member.id, email: me }, org)).rejects.toThrow();
    expect((await orgsForEmail(db, me))[0]!.isOwner).toBe(false);
  });
  it("a competency set shared by the owner appears for members, and only the owner can share", async () => {
    const db = await createTestDb();
    const owner = await makeCoach(db); const member = await makeCoach(db); const other = await makeCoach(db);
    const oe = await emailOf(db, owner.id), me = await emailOf(db, member.id);
    const org = await createOrganisation(db, admin, "Practice", oe, 5);
    await inviteMember(db, { id: owner.id, email: oe }, org, me);
    await createFramework(db, owner.id, "House style", "Warm challenge: says the hard thing kindly\nClean contracting", org);
    expect((await listFrameworks(db, member.id)).some((f) => f.name === "House style (team)")).toBe(true);
    expect((await listFrameworks(db, other.id)).some((f) => f.name.startsWith("House style"))).toBe(false);
    await expect(createFramework(db, member.id, "Mine", "A\nB", org)).rejects.toThrow(/owner/);
  });
});
