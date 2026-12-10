import { randomBytes } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { assessmentResults, threesixtyRaters, threesixtyResponses, threesixtyRounds } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import { sha256Hex, type Cipher } from "@/lib/security/crypto";
import { requireOwnCoachee, AccessDenied, type Actor } from "@/lib/security/access";
import { ALL_ITEMS, GROUPS, type GroupId } from "./items";
import { scoreRound, type RaterInput } from "./score";

const groupOk = (g: string): g is GroupId => GROUPS.some((x) => x.id === g);

async function ownRound(db: Db, actor: Actor, coacheeId: string, roundId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const [r] = await db.select().from(threesixtyRounds).where(and(eq(threesixtyRounds.id, roundId), eq(threesixtyRounds.coacheeId, c.id))).limit(1);
  if (!r) throw new AccessDenied("Round not found");
  return r;
}

export async function createRound(db: Db, actor: Actor, coacheeId: string, title: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const [r] = await db.insert(threesixtyRounds).values({ coacheeId: c.id, coachId: actor.userId, title: title.trim() || "HDS 360" }).returning({ id: threesixtyRounds.id });
  await audit(db, { actorId: actor.userId, action: "hds360.round_created", entity: "coachee", entityId: c.id, coacheeId: c.id });
  return r!.id;
}

export async function addRater(db: Db, cipher: Cipher, actor: Actor, coacheeId: string, roundId: string, group: string, label: string) {
  const r = await ownRound(db, actor, coacheeId, roundId);
  if (r.status !== "open") throw new Error("This round is closed");
  if (!groupOk(group)) throw new Error("Choose a rater group");
  const token = randomBytes(18).toString("base64url");
  await db.insert(threesixtyRaters).values({ roundId: r.id, group, tokenHash: sha256Hex(token), tokenEnc: cipher.encrypt(token), labelEnc: label.trim() ? cipher.encrypt(label.trim()) : null });
  return token;
}

export async function removeRater(db: Db, actor: Actor, coacheeId: string, roundId: string, raterId: string) {
  const r = await ownRound(db, actor, coacheeId, roundId);
  await db.delete(threesixtyRaters).where(and(eq(threesixtyRaters.id, raterId), eq(threesixtyRaters.roundId, r.id)));
}

export async function closeRound(db: Db, actor: Actor, coacheeId: string, roundId: string) {
  const r = await ownRound(db, actor, coacheeId, roundId);
  await db.update(threesixtyRounds).set({ status: "closed", closedAt: new Date() }).where(eq(threesixtyRounds.id, r.id));
  await audit(db, { actorId: actor.userId, action: "hds360.round_closed", entity: "coachee", entityId: r.coacheeId, coacheeId: r.coacheeId });
}

export async function listRounds(db: Db, cipher: Cipher, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const rounds = await db.select().from(threesixtyRounds).where(eq(threesixtyRounds.coacheeId, c.id)).orderBy(desc(threesixtyRounds.createdAt));
  const out = [];
  for (const r of rounds) {
    const raters = await db.select().from(threesixtyRaters).where(eq(threesixtyRaters.roundId, r.id)).orderBy(threesixtyRaters.createdAt);
    out.push({
      ...r,
      raters: raters.map((x) => ({ id: x.id, group: x.group as GroupId, label: x.labelEnc ? cipher.decrypt(x.labelEnc) : "", token: x.submittedAt ? null : cipher.decrypt(x.tokenEnc), submitted: !!x.submittedAt })),
    });
  }
  return out;
}

/** The latest imported Hogan HDS percentiles for this coachee, or null. */
export async function latestHds(db: Db, coacheeId: string) {
  const [r] = await db.select().from(assessmentResults).where(and(eq(assessmentResults.coacheeId, coacheeId), eq(assessmentResults.assessmentId, "hogan-hds"))).orderBy(desc(assessmentResults.importedAt)).limit(1);
  return r ? { scores: r.scores, importedAt: r.importedAt } : null;
}

export async function roundReport(db: Db, cipher: Cipher, actor: Actor, coacheeId: string, roundId: string) {
  const r = await ownRound(db, actor, coacheeId, roundId);
  const raters = await db.select().from(threesixtyRaters).where(and(eq(threesixtyRaters.roundId, r.id)));
  const done = raters.filter((x) => x.submittedAt);
  const resp = [];
  for (const x of done) {
    const rows = await db.select().from(threesixtyResponses).where(eq(threesixtyResponses.raterId, x.id));
    resp.push({ group: x.group as GroupId, answers: Object.fromEntries(rows.map((q) => [q.itemKey, q.value])) } satisfies RaterInput);
  }
  const hds = await latestHds(db, r.coacheeId);
  void cipher;
  return { round: r, invited: raters.length, hds, result: scoreRound(resp, hds?.scores ?? null) };
}

/** Public: a rater opens their own link. */
export async function openRater(db: Db, token: string) {
  const [x] = await db.select().from(threesixtyRaters).where(eq(threesixtyRaters.tokenHash, sha256Hex(token))).limit(1);
  if (!x || x.submittedAt) return null;
  const [r] = await db.select().from(threesixtyRounds).where(eq(threesixtyRounds.id, x.roundId)).limit(1);
  if (!r || r.status !== "open") return null;
  return { rater: x, round: r };
}

export async function submitRater(db: Db, token: string, answers: Record<string, number>) {
  const o = await openRater(db, token);
  if (!o) throw new Error("This link is not available any more.");
  const missing = ALL_ITEMS.filter((i) => !Number.isInteger(answers[i.key]) || answers[i.key]! < 1 || answers[i.key]! > 5);
  if (missing.length) throw new Error(`Please answer every statement (${missing.length} left)`);
  await db.insert(threesixtyResponses).values(ALL_ITEMS.map((i) => ({ raterId: o.rater.id, itemKey: i.key, value: answers[i.key]! })));
  await db.update(threesixtyRaters).set({ submittedAt: new Date() }).where(eq(threesixtyRaters.id, o.rater.id));
}
