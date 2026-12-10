import { and, count, eq, gte, isNull, inArray, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { aiRequests, coachees, coachInvites, organisationMembers, organisations, sessions, user } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import { isAdminEmail, NotAdmin } from "@/lib/admin/admin";

/**
 * Team plans. An administrator creates an organisation and sets its seats. The owner invites coaches into those seats.
 * What the owner sees about a member is counts only (coachees, sessions). Coachee data stays with each coach, and a coach who
 * leaves the team keeps their account and their coachees. Credits are still per coach.
 */
const clean = (email: string) => {
  const e = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new Error("Enter a valid email address");
  return e;
};
export type Person = { id: string; email: string };

async function activeMembers(db: Db, orgId: string) {
  return db.select().from(organisationMembers).where(and(eq(organisationMembers.orgId, orgId), isNull(organisationMembers.removedAt)));
}

async function ownerOf(db: Db, who: Person, orgId: string) {
  const [o] = await db.select().from(organisations).where(and(eq(organisations.id, orgId), isNull(organisations.archivedAt))).limit(1);
  if (!o || o.ownerEmail !== who.email.toLowerCase()) throw new Error("Only the team owner can do this");
  return o;
}

/** Makes sure a coach with this email is allowed to sign up. Existing accounts need nothing. */
async function allowSignup(db: Db, email: string, invitedBy: string) {
  const [u] = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
  if (u) return;
  await db.insert(coachInvites).values({ email, invitedBy, startingCredits: 0 }).onConflictDoUpdate({ target: coachInvites.email, set: { revokedAt: null } });
}

export async function createOrganisation(db: Db, admin: Person, name: string, ownerEmail: string, seatLimit: number) {
  if (!isAdminEmail(admin.email)) throw new NotAdmin();
  const n = name.trim().slice(0, 100);
  if (!n) throw new Error("Give the team a name");
  if (!Number.isInteger(seatLimit) || seatLimit < 1 || seatLimit > 500) throw new Error("Seats must be a whole number from 1 to 500");
  const owner = clean(ownerEmail);
  const [o] = await db.insert(organisations).values({ name: n, ownerEmail: owner, seatLimit }).returning();
  await db.insert(organisationMembers).values({ orgId: o!.id, email: owner });
  await allowSignup(db, owner, admin.id);
  await audit(db, { actorId: admin.id, action: "organisation.created", entity: "organisation", entityId: o!.id, meta: { seatLimit } });
  return o!.id;
}

export async function setSeatLimit(db: Db, admin: Person, orgId: string, seatLimit: number) {
  if (!isAdminEmail(admin.email)) throw new NotAdmin();
  if (!Number.isInteger(seatLimit) || seatLimit < 1 || seatLimit > 500) throw new Error("Seats must be a whole number from 1 to 500");
  const used = (await activeMembers(db, orgId)).length;
  if (seatLimit < used) throw new Error(`${used} seats are in use. Remove members first.`);
  await db.update(organisations).set({ seatLimit }).where(eq(organisations.id, orgId));
  await audit(db, { actorId: admin.id, action: "organisation.seats_changed", entity: "organisation", entityId: orgId, meta: { seatLimit } });
}

export async function listOrganisations(db: Db, admin: Person) {
  if (!isAdminEmail(admin.email)) throw new NotAdmin();
  const orgs = await db.select().from(organisations).where(isNull(organisations.archivedAt));
  const out = [];
  for (const o of orgs) out.push({ ...o, used: (await activeMembers(db, o.id)).length });
  return out;
}

/** The organisations this email belongs to (not removed). Used for the Team link and for shared competency sets. */
export async function orgsForEmail(db: Db, email: string) {
  const e = email.trim().toLowerCase();
  const rows = await db.select({ id: organisations.id, name: organisations.name, ownerEmail: organisations.ownerEmail }).from(organisationMembers)
    .innerJoin(organisations, eq(organisations.id, organisationMembers.orgId))
    .where(and(eq(organisationMembers.email, e), isNull(organisationMembers.removedAt), isNull(organisations.archivedAt)));
  return rows.map((r) => ({ ...r, isOwner: r.ownerEmail === e }));
}

/** Owner view: seats and per-member counts. No coachee names, labels or content. */
export async function teamOverview(db: Db, who: Person, orgId: string, days = 30) {
  const o = await ownerOf(db, who, orgId);
  const members = await activeMembers(db, orgId);
  const since = new Date(Date.now() - days * 86_400_000);
  const rows = [];
  for (const m of members) {
    const [u] = await db.select({ id: user.id, name: user.name }).from(user).where(eq(user.email, m.email)).limit(1);
    let c = 0, s = 0, used = 0;
    if (u) {
      used = Number((await db.select({ n: sql<number>`coalesce(sum(${aiRequests.creditsCharged}), 0)` }).from(aiRequests).where(and(eq(aiRequests.coachId, u.id), eq(aiRequests.chargedOrgId, orgId), gte(aiRequests.createdAt, since))))[0]!.n);
      c = (await db.select({ n: count() }).from(coachees).where(and(eq(coachees.coachId, u.id), isNull(coachees.deletedAt))))[0]!.n;
      s = (await db.select({ n: count() }).from(sessions).where(and(eq(sessions.coachId, u.id), gte(sessions.createdAt, since))))[0]!.n;
    }
    rows.push({ email: m.email, name: u?.name ?? null, joined: !!u, isOwner: m.email === o.ownerEmail, coachees: c, sessions: s, poolCreditsUsed: used });
  }
  return { org: o, seatsUsed: members.length, members: rows };
}

export async function inviteMember(db: Db, who: Person, orgId: string, email: string) {
  const o = await ownerOf(db, who, orgId);
  const e = clean(email);
  const members = await activeMembers(db, orgId);
  if (members.some((m) => m.email === e)) throw new Error("That person is already in the team");
  if (members.length >= o.seatLimit) throw new Error(`All ${o.seatLimit} seats are in use. Ask your administrator for more.`);
  await db.insert(organisationMembers).values({ orgId, email: e }).onConflictDoUpdate({ target: [organisationMembers.orgId, organisationMembers.email], set: { removedAt: null } });
  await allowSignup(db, e, who.id);
  await audit(db, { actorId: who.id, action: "team.member_invited", entity: "organisation", entityId: orgId });
}

export async function removeMember(db: Db, who: Person, orgId: string, email: string) {
  const o = await ownerOf(db, who, orgId);
  const e = clean(email);
  if (e === o.ownerEmail) throw new Error("The owner cannot be removed");
  await db.update(organisationMembers).set({ removedAt: new Date() }).where(and(eq(organisationMembers.orgId, orgId), eq(organisationMembers.email, e)));
  await audit(db, { actorId: who.id, action: "team.member_removed", entity: "organisation", entityId: orgId });
}

/** Org ids whose shared competency sets this coach may use. */
export async function orgIdsForEmail(db: Db, email: string) {
  return (await orgsForEmail(db, email)).map((o) => o.id);
}
void inArray; void sql;

/** Administrator adds or removes credits in a team's shared pool (gifts, test credits, corrections). Always with a reason. */
export async function adjustPool(db: Db, admin: Person, orgId: string, amount: number, reason: string) {
  if (!isAdminEmail(admin.email)) throw new NotAdmin();
  if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 100_000) throw new Error("Enter a whole number of credits, not zero");
  if (!reason.trim()) throw new Error("Give a reason, so the pool can be explained later");
  const [o] = await db.select().from(organisations).where(eq(organisations.id, orgId)).limit(1);
  if (!o) throw new Error("Team not found");
  if (o.creditsPool + amount < 0) throw new Error("That would take the pool below zero");
  await db.update(organisations).set({ creditsPool: sql`${organisations.creditsPool} + ${amount}` }).where(eq(organisations.id, orgId));
  await audit(db, { actorId: admin.id, action: "pool.adjusted", entity: "organisation", entityId: orgId, meta: { amount, reason: reason.trim().slice(0, 200) } });
}
