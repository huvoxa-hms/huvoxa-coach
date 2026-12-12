import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { goalEvidence, coacheeActivities, coachees, commitments, goalRatings, goals, sessions, sponsorLinks } from "@/lib/db/schema";
import { audit } from "@/lib/security/audit";
import { sha256Hex, type Cipher } from "@/lib/security/crypto";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";
import { openAccess } from "@/lib/phase2/coachee-app";

const DAYS = 60;

/** Everything a sponsor can ever be shown. Each one is approved by the coachee separately. */
export const SECTIONS = [
  { key: "goal", title: "Goal", blurb: "The goal in plain words." },
  { key: "confidence", title: "Confidence over time", blurb: "Your own 0 to 10 ratings of how confident you are in reaching the goal." },
  { key: "sessions", title: "Sessions held", blurb: "How many coaching sessions have taken place." },
  { key: "experiments", title: "Experiments", blurb: "How many experiments were kept, not kept, or are still open." },
  { key: "activities", title: "Between-session activities", blurb: "How many activities from your coach are done." },
  { key: "change", title: "What has changed", blurb: "Specific changes your coach has seen or heard about, each one chosen by your coach. You can read them before you decide." },
  { key: "themes", title: "Coach's themes", blurb: "A short note your coach wrote about what you are working on. You can read it before you decide." },
] as const;
export type SectionKey = (typeof SECTIONS)[number]["key"];
const KEYS = SECTIONS.map((s) => s.key) as string[];
const clean = (list: string[]) => KEYS.filter((k) => list.includes(k));

/**
 * The coach drafts a report: which sections, and an optional short themes note. Nothing is visible to the sponsor
 * until the coachee approves, section by section, in their own app. The link is shown to the coach once.
 */
export async function createSponsorLink(db: Db, cipher: Cipher, actor: Actor, coacheeId: string, input: { sections: string[]; themes?: string }) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const sections = clean(input.sections);
  if (!sections.length) throw new Error("Choose at least one section to ask the coachee about");
  const themes = (input.themes ?? "").trim().slice(0, 600);
  if (sections.includes("themes") && !themes) throw new Error("Write the themes note, or untick that section");
  const token = randomBytes(24).toString("base64url");
  await db.insert(sponsorLinks).values({
    coacheeId: c.id, coachId: actor.userId, tokenHash: sha256Hex(token), sections, approved: [], status: "awaiting",
    themesEnc: sections.includes("themes") ? cipher.encrypt(themes) : null,
    expiresAt: new Date(Date.now() + DAYS * 86_400_000),
  });
  await audit(db, { actorId: actor.userId, action: "sponsor_report.requested", entity: "coachee", entityId: c.id, coacheeId: c.id, ip: actor.ip });
  return { token, expiresInDays: DAYS };
}

export async function revokeSponsorLinks(db: Db, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  await db.update(sponsorLinks).set({ revokedAt: new Date() }).where(and(eq(sponsorLinks.coacheeId, c.id), isNull(sponsorLinks.revokedAt)));
  await audit(db, { actorId: actor.userId, action: "sponsor_link.revoked", entity: "coachee", entityId: c.id, coacheeId: c.id });
}

/** For the coach: where each report stands. Never includes the token. */
export async function sponsorStatus(db: Db, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const rows = await db.select().from(sponsorLinks).where(and(eq(sponsorLinks.coacheeId, c.id), isNull(sponsorLinks.revokedAt))).orderBy(desc(sponsorLinks.createdAt));
  return rows.map((r) => ({ id: r.id, status: r.status, sections: r.sections, approved: r.approved, expiresAt: r.expiresAt, createdAt: r.createdAt }));
}

/** For the coachee, in their own app: the open request, showing exactly what each section would say. */
export async function pendingSponsorRequest(db: Db, cipher: Cipher, token: string) {
  const o = await openAccess(db, token);
  if (!o) return null;
  const rows = await db.select().from(sponsorLinks).where(and(eq(sponsorLinks.coacheeId, o.coachee.id), isNull(sponsorLinks.revokedAt), gt(sponsorLinks.expiresAt, new Date()))).orderBy(desc(sponsorLinks.createdAt));
  const open = rows.find((r) => r.status === "awaiting");
  const live = rows.filter((r) => r.status === "active");
  const content = await sectionContent(db, cipher, o.coachee.id, open ? (open as never) : null);
  return {
    request: open ? { id: open.id, sections: open.sections.filter((k) => KEYS.includes(k)), expiresAt: open.expiresAt } : null,
    sharing: live.map((r) => ({ id: r.id, approved: r.approved, expiresAt: r.expiresAt })),
    preview: content,
  };
}

/** The coachee approves some, all or none of the asked-for sections. Declining everything declines the request. */
export async function respondToSponsorRequest(db: Db, token: string, linkId: string, approve: string[]) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more.");
  const [l] = await db.select().from(sponsorLinks).where(and(eq(sponsorLinks.id, linkId), eq(sponsorLinks.coacheeId, o.coachee.id), isNull(sponsorLinks.revokedAt))).limit(1);
  if (!l || l.status !== "awaiting") throw new Error("There is nothing waiting for your answer.");
  const approved = clean(approve).filter((k) => l.sections.includes(k));
  await db.update(sponsorLinks).set({ approved, status: approved.length ? "active" : "declined", coacheeAgreedAt: approved.length ? new Date() : null, respondedAt: new Date() }).where(eq(sponsorLinks.id, l.id));
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: approved.length ? "sponsor_report.approved" : "sponsor_report.declined", entity: "coachee", entityId: o.coachee.id, coacheeId: o.coachee.id, meta: { approved } });
}

/** The coachee can withdraw at any time. The sponsor's link stops working straight away. */
export async function stopSponsorSharing(db: Db, token: string) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more.");
  await db.update(sponsorLinks).set({ status: "stopped", revokedAt: new Date() }).where(and(eq(sponsorLinks.coacheeId, o.coachee.id), isNull(sponsorLinks.revokedAt)));
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: "sponsor_report.stopped", entity: "coachee", entityId: o.coachee.id, coacheeId: o.coachee.id });
}

type Link = { sections: string[]; themesEnc: string | null } | null;

/** The real numbers and words behind each section, for one coachee. Used for the coachee's preview and for the sponsor page. */
async function sectionContent(db: Db, cipher: Cipher, coacheeId: string, link: Link) {
  const [goal] = await db.select().from(goals).where(eq(goals.coacheeId, coacheeId)).limit(1);
  const [ratings, cms, acts, sess] = await Promise.all([
    db.select().from(goalRatings).where(eq(goalRatings.coacheeId, coacheeId)).orderBy(asc(goalRatings.createdAt)),
    db.select({ status: commitments.status }).from(commitments).where(eq(commitments.coacheeId, coacheeId)),
    db.select({ status: coacheeActivities.status }).from(coacheeActivities).where(eq(coacheeActivities.coacheeId, coacheeId)),
    db.select({ status: sessions.status }).from(sessions).where(eq(sessions.coacheeId, coacheeId)),
  ]);
  const evRows = await db.select().from(goalEvidence).where(and(eq(goalEvidence.coacheeId, coacheeId), eq(goalEvidence.shareable, true))).orderBy(desc(goalEvidence.observedOn));
  const change = evRows.map((e) => { let note = ""; try { note = cipher.decrypt(e.noteEnc); } catch { /* unreadable */ } return { kind: e.kind, result: e.result, note, at: e.observedOn }; });
  let themes: string | null = null;
  if (link?.themesEnc) { try { themes = cipher.decrypt(link.themesEnc); } catch { themes = null; } }
  return {
    goal: goal?.text ?? null,
    confidence: ratings.map((r) => ({ at: r.createdAt, rating: r.rating })),
    sessionsHeld: sess.filter((s) => s.status === "analysed" || s.status === "closed" || s.status === "notes_only").length,
    experiments: { kept: cms.filter((x) => x.status === "kept").length, notKept: cms.filter((x) => x.status === "not_kept").length, open: cms.filter((x) => x.status === "open").length },
    activities: { done: acts.filter((a) => a.status === "done").length, total: acts.length },
    change,
    themes,
  };
}

/** What the sponsor sees: only the sections the coachee approved. No session content, notes, assessments or 360 detail. */
export async function sponsorSummary(db: Db, cipher: Cipher, token: string) {
  const [l] = await db.select().from(sponsorLinks).where(and(eq(sponsorLinks.tokenHash, sha256Hex(token)), isNull(sponsorLinks.revokedAt), gt(sponsorLinks.expiresAt, new Date()))).limit(1);
  if (!l) return null;
  const [c] = await db.select().from(coachees).where(and(eq(coachees.id, l.coacheeId), isNull(coachees.deletedAt))).limit(1);
  if (!c) return null;
  if (l.status !== "active") return { waiting: l.status === "awaiting", expiresAt: l.expiresAt, approved: [] as string[] } as const;
  const all = await sectionContent(db, cipher, c.id, l);
  const ok = new Set(l.approved);
  await audit(db, { actorId: null, action: "sponsor_link.viewed", entity: "coachee", entityId: c.id, coacheeId: c.id });
  return {
    waiting: false as const,
    approved: l.approved,
    expiresAt: l.expiresAt,
    goal: ok.has("goal") ? all.goal : undefined,
    confidence: ok.has("confidence") ? all.confidence : undefined,
    sessionsHeld: ok.has("sessions") ? all.sessionsHeld : undefined,
    experiments: ok.has("experiments") ? all.experiments : undefined,
    activities: ok.has("activities") ? all.activities : undefined,
    change: ok.has("change") ? all.change : undefined,
    themes: ok.has("themes") ? all.themes : undefined,
  };
}
