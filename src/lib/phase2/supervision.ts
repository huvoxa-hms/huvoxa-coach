import { randomBytes } from "node:crypto";
import { and, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coachProfiles, coachees, commitments, debriefs, sessions, supervisorInvites, supervisorShares, transcripts, user } from "@/lib/db/schema";
import { loadVault } from "@/lib/privacy/vault";
import { findLeaks } from "@/lib/privacy/deidentify";
import { AccessDenied, requireOwnCoachee, requireShare, type Actor } from "@/lib/security/access";
import { audit } from "@/lib/security/audit";
import { sha256Hex, type Cipher } from "@/lib/security/crypto";
import { sendEmail } from "@/lib/email";

/**
 * Supervisor role (spec s19). The coach invites a supervisor and shares item by item. The coachee can say no, and then
 * nothing can be shared. Supervisors never see audio, private notes, risk flags or real names: only the de-identified
 * results the coach chose, until the coach withdraws access.
 */
export const SUPERVISOR_AGREEMENT_VERSION = "2026-12-v1";
export const SUPERVISOR_AGREEMENT = `I will keep everything shared with me in supervision confidential.
I will only see de-identified material the coach chooses to share, and I will not try to identify the coachee.
I will not copy, store or pass on what I see, and I will stop using it when the coach withdraws access.
This is supervision, not a diagnosis or assessment of the coachee.`;

export const SHARE_ITEMS = {
  summary: "Session summary",
  layer_coverage: "Layer coverage",
  commitments: "Commitments",
  coach_feedback: "Feedback on the coach",
  boundary_flags: "Boundary flags",
  next_focus: "Next session focus",
  coach_metrics: "Questioning metrics",
  extracts: "Transcript extracts you choose",
} as const;
export type ShareItem = keyof typeof SHARE_ITEMS;

const DAYS = 14;

export async function inviteSupervisor(db: Db, actor: Actor, email: string, baseUrl: string) {
  if (actor.role !== "coach") throw new AccessDenied("Only coaches can invite supervisors");
  const clean = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) throw new Error("Enter a valid email address");
  const token = randomBytes(24).toString("base64url");
  await db.insert(supervisorInvites).values({ coachId: actor.userId, email: clean, tokenHash: sha256Hex(token), expiresAt: new Date(Date.now() + DAYS * 86_400_000) });
  const link = `${baseUrl}/supervisor/accept?token=${token}`;
  await sendEmail({ to: clean, subject: "You are invited as a supervisor on Huvoxa Coach", text: `A coach has invited you to supervise on Huvoxa Coach.\n\nCreate your account or sign in with this email address, then accept here:\n${link}\n\nThe link works for ${DAYS} days.` });
  await audit(db, { actorId: actor.userId, action: "supervisor.invited", entity: "supervisor_invite", entityId: clean });
  return { link };
}

/** Used by sign-up: an email with a live invite may create an account. */
export async function hasLiveSupervisorInvite(db: Db, email: string) {
  const [i] = await db.select({ id: supervisorInvites.id }).from(supervisorInvites)
    .where(and(eq(supervisorInvites.email, email.trim().toLowerCase()), isNull(supervisorInvites.acceptedAt), isNull(supervisorInvites.revokedAt), gt(supervisorInvites.expiresAt, new Date()))).limit(1);
  return !!i;
}

export async function acceptSupervisorInvite(db: Db, userId: string, token: string, agreed: boolean) {
  if (!agreed) throw new Error("Agree to the confidentiality statement to continue");
  const [inv] = await db.select().from(supervisorInvites).where(and(eq(supervisorInvites.tokenHash, sha256Hex(token)), isNull(supervisorInvites.acceptedAt), isNull(supervisorInvites.revokedAt), gt(supervisorInvites.expiresAt, new Date()))).limit(1);
  if (!inv) throw new Error("This invitation is not valid any more. Ask the coach for a new one.");
  const [u] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
  if (!u || u.email.toLowerCase() !== inv.email) throw new Error("Sign in with the email address the invitation was sent to");
  const [p] = await db.select().from(coachProfiles).where(eq(coachProfiles.userId, userId)).limit(1);
  if (p && p.role !== "supervisor") throw new Error("This account is a coach account. Use a different email address for supervision.");
  if (!p) await db.insert(coachProfiles).values({ userId, role: "supervisor", registrationAcceptedAt: new Date(), agreementVersion: SUPERVISOR_AGREEMENT_VERSION, ethicsAcknowledgedAt: new Date(), notSafetyToolAcknowledgedAt: new Date() });
  await db.update(supervisorInvites).set({ acceptedAt: new Date(), supervisorId: userId }).where(eq(supervisorInvites.id, inv.id));
  await audit(db, { actorId: userId, action: "supervisor.accepted", entity: "supervisor_invite", entityId: inv.id });
}

export async function listSupervisors(db: Db, actor: Actor) {
  return db.select().from(supervisorInvites).where(and(eq(supervisorInvites.coachId, actor.userId), isNull(supervisorInvites.revokedAt))).orderBy(desc(supervisorInvites.createdAt));
}

/** Withdrawing a supervisor also withdraws every share to them, at once. */
export async function revokeSupervisor(db: Db, actor: Actor, inviteId: string) {
  const [inv] = await db.select().from(supervisorInvites).where(and(eq(supervisorInvites.id, inviteId), eq(supervisorInvites.coachId, actor.userId))).limit(1);
  if (!inv) throw new AccessDenied("Invitation not found");
  await db.update(supervisorInvites).set({ revokedAt: new Date() }).where(eq(supervisorInvites.id, inv.id));
  if (inv.supervisorId) await db.update(supervisorShares).set({ revokedAt: new Date() }).where(and(eq(supervisorShares.coachId, actor.userId), eq(supervisorShares.supervisorId, inv.supervisorId), isNull(supervisorShares.revokedAt)));
  await audit(db, { actorId: actor.userId, action: "supervisor.revoked", entity: "supervisor_invite", entityId: inv.id });
}

export async function shareWithSupervisor(db: Db, actor: Actor, input: { inviteId: string; sessionId: string; items: string[]; warningConfirmed: boolean }) {
  if (actor.role !== "coach") throw new AccessDenied("Only coaches can share");
  if (!input.warningConfirmed) throw new Error("Confirm that the coachee's consent covers this before sharing");
  const items = [...new Set(input.items)].filter((i): i is ShareItem => i in SHARE_ITEMS && i !== "extracts"); // extracts have their own flow
  if (items.length === 0) throw new Error("Choose at least one item to share");
  const [inv] = await db.select().from(supervisorInvites).where(and(eq(supervisorInvites.id, input.inviteId), eq(supervisorInvites.coachId, actor.userId), isNull(supervisorInvites.revokedAt))).limit(1);
  if (!inv?.supervisorId) throw new Error("That supervisor has not accepted the invitation yet");
  const [s] = await db.select().from(sessions).where(and(eq(sessions.id, input.sessionId), eq(sessions.coachId, actor.userId))).limit(1);
  if (!s) throw new AccessDenied("Session not found");
  const c = await requireOwnCoachee(db, actor, s.coacheeId);
  if (c.supervisorShareDeclinedAt) throw new Error("This coachee has said no to supervision sharing. Nothing from their sessions can be shared.");
  if (!["analysed", "closed"].includes(s.status)) throw new Error("Only a finished debrief can be shared");
  const [row] = await db.insert(supervisorShares).values({ coachId: actor.userId, supervisorId: inv.supervisorId, coacheeId: c.id, sessionId: s.id, items, warningConfirmedAt: new Date() }).returning();
  await audit(db, { actorId: actor.userId, action: "share.created", entity: "supervisor_share", entityId: row!.id, coacheeId: c.id, ip: actor.ip, meta: { items, to: inv.supervisorId } });
  return row!;
}

export async function revokeShare(db: Db, actor: Actor, shareId: string) {
  const [sh] = await db.select().from(supervisorShares).where(and(eq(supervisorShares.id, shareId), eq(supervisorShares.coachId, actor.userId))).limit(1);
  if (!sh) throw new AccessDenied("Share not found");
  await db.update(supervisorShares).set({ revokedAt: new Date() }).where(eq(supervisorShares.id, sh.id));
  await audit(db, { actorId: actor.userId, action: "share.revoked", entity: "supervisor_share", entityId: sh.id, coacheeId: sh.coacheeId });
}

/** A coachee who says no also ends every existing share of their material. */
export async function revokeSharesForCoachee(db: Db, coacheeId: string) {
  await db.update(supervisorShares).set({ revokedAt: new Date() }).where(and(eq(supervisorShares.coacheeId, coacheeId), isNull(supervisorShares.revokedAt)));
}

/** What the supervisor sees: only the chosen items, de-identified. Never risk flags, notes, audio or real names. */
export async function sharedView(db: Db, actor: Actor, shareId: string) {
  const sh = await requireShare(db, actor, shareId);
  const [c] = await db.select().from(coachees).where(eq(coachees.id, sh.coacheeId)).limit(1);
  if (!c || c.deletedAt || c.supervisorShareDeclinedAt) throw new AccessDenied("Share not found");
  const [d] = sh.sessionId ? await db.select().from(debriefs).where(eq(debriefs.sessionId, sh.sessionId)).limit(1) : [];
  if (!d) throw new AccessDenied("Share not found");
  const cm = await db.select().from(commitments).where(eq(commitments.sessionId, sh.sessionId!));
  const map: Record<Exclude<ShareItem, "extracts">, unknown> = {
    summary: d.summary, layer_coverage: d.layerCoverage, commitments: cm.map((x) => ({ trigger: x.trigger, action: x.action, fallback: x.fallback })), coach_feedback: d.coachFeedback,
    boundary_flags: (d.boundaryFlags as { note: string; suggested_step?: string }[]).map((f) => ({ note: f.note, step: f.suggested_step ?? "contract" })), // quotes are left out
    next_focus: d.nextFocus, coach_metrics: d.coachMetrics,
  };
  const out: Partial<Record<ShareItem, unknown>> = {};
  for (const i of sh.items as ShareItem[]) if (i in map) out[i] = map[i as keyof typeof map];
  let extracts: { at: string; who: string; text: string }[] = [];
  if ((sh.items as string[]).includes("extracts") && sh.extracts?.length && sh.sessionId) {
    const [t] = await db.select().from(transcripts).where(eq(transcripts.sessionId, sh.sessionId)).limit(1);
    extracts = sh.extracts.map((n) => t?.segments?.[n]).filter(Boolean).map((x) => ({ at: `${String(Math.floor(x!.startSec / 60)).padStart(2, "0")}:${String(Math.floor(x!.startSec % 60)).padStart(2, "0")}`, who: x!.speaker === "coach" ? "Coach" : x!.speaker === "coachee" ? "Coachee" : "Speaker", text: x!.text }));
  }
  return { sharedAt: sh.sharedAt, items: out, extracts };
}

export async function sharesForSupervisor(db: Db, actor: Actor) {
  if (actor.role !== "supervisor") throw new AccessDenied("Only supervisors can list shares");
  return db.select({ id: supervisorShares.id, sharedAt: supervisorShares.sharedAt, items: supervisorShares.items, coachName: user.name })
    .from(supervisorShares).innerJoin(user, eq(user.id, supervisorShares.coachId))
    .where(and(eq(supervisorShares.supervisorId, actor.userId), isNull(supervisorShares.revokedAt))).orderBy(desc(supervisorShares.sharedAt));
}

/** Supervision pack: the coach's own growth, boundary flags and questions to explore. No coachee material, only counts and the coach's own patterns. */
export async function supervisionPack(db: Db, actor: Actor, limit = 10) {
  if (actor.role !== "coach") throw new AccessDenied("Only coaches can build a pack");
  const rows = await db.select({ d: debriefs, at: sessions.createdAt }).from(debriefs).innerJoin(sessions, eq(sessions.id, debriefs.sessionId))
    .where(eq(sessions.coachId, actor.userId)).orderBy(desc(debriefs.createdAt)).limit(limit);
  const metrics = rows.map((r) => ({ at: r.at, ...(r.d.coachMetrics as Record<string, number>) })).reverse() as Record<string, number | Date>[];
  const bf = rows.flatMap((r) => r.d.boundaryFlags as { suggested_step?: string }[]);
  const improve = rows.flatMap((r) => (r.d.coachFeedback as { improve: string[] }).improve);
  const steps = { contract: 0, refer: 0, supervision: 0 };
  for (const f of bf) steps[(f.suggested_step as keyof typeof steps) ?? "contract"]++;
  const avg = (k: string) => { const v = metrics.map((m) => m[k]).filter((x): x is number => typeof x === "number"); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  const questions: string[] = [];
  if (steps.refer + steps.supervision > 0) questions.push("Several sessions moved into personal or therapeutic territory. How do I decide when to contract and when to refer?");
  const talk = avg("coachTalkPct"); if (talk !== null && talk > 40) questions.push("My talk share is high. What is behind my urge to fill silence?");
  const open = avg("openPct"); if (open !== null && open < 60) questions.push("I ask many closed questions. What would help me slow down and open them up?");
  return { sessions: rows.length, trend: metrics, averages: { coachTalkPct: talk, openPct: open }, boundary: steps, recurringImprovements: improve.slice(0, 8), questionsToExplore: questions };
}

/** The most extract text one share may carry. Keeps sharing to the few moments that matter, not the whole session. */
export const MAX_EXTRACTS = 12;
export const MAX_EXTRACT_CHARS = 2500;

/** The de-identified segments the coach can choose from. Real names are never in this text. */
export async function extractCandidates(db: Db, actor: Actor, sessionId: string) {
  const [s] = await db.select().from(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.coachId, actor.userId))).limit(1);
  if (!s) throw new AccessDenied("Session not found");
  const [t] = await db.select().from(transcripts).where(eq(transcripts.sessionId, sessionId)).limit(1);
  return { session: s, segments: (t?.segments ?? []).map((x, i) => ({ i, startSec: x.startSec, speaker: x.speaker, text: x.text })) };
}

/**
 * Share chosen transcript moments with a supervisor. The coach picks each segment. Before saving, the text is checked
 * again against the coachee's name vault, and the share is refused if anything identifying is still in it.
 */
export async function shareExtracts(db: Db, cipher: Cipher, actor: Actor, input: { inviteId: string; sessionId: string; indexes: number[]; withDebrief: boolean; warningConfirmed: boolean }) {
  if (actor.role !== "coach") throw new AccessDenied("Only coaches can share");
  if (!input.warningConfirmed) throw new Error("Confirm that the coachee's consent covers this before sharing");
  const idx = [...new Set(input.indexes)].filter((n) => Number.isInteger(n) && n >= 0).sort((a, b) => a - b);
  if (!idx.length) throw new Error("Tick at least one moment to share");
  if (idx.length > MAX_EXTRACTS) throw new Error(`Share at most ${MAX_EXTRACTS} moments at a time`);
  const { session: s, segments } = await extractCandidates(db, actor, input.sessionId);
  const chosen = idx.map((n) => segments[n]);
  if (chosen.some((x) => !x)) throw new Error("One of those moments does not exist");
  const text = chosen.map((x) => x!.text).join("\n");
  if (text.length > MAX_EXTRACT_CHARS) throw new Error("That is too much text. Choose shorter or fewer moments.");
  const c = await requireOwnCoachee(db, actor, s.coacheeId);
  if (c.supervisorShareDeclinedAt) throw new Error("This coachee has said no to supervision sharing. Nothing from their sessions can be shared.");
  if (!["analysed", "closed"].includes(s.status)) throw new Error("Only a finished debrief can be shared");
  const [inv] = await db.select().from(supervisorInvites).where(and(eq(supervisorInvites.id, input.inviteId), eq(supervisorInvites.coachId, actor.userId), isNull(supervisorInvites.revokedAt))).limit(1);
  if (!inv?.supervisorId) throw new Error("That supervisor has not accepted the invitation yet");
  const vault = await loadVault(db, cipher, c.id);
  if (findLeaks(text, vault).length) throw new Error("A real name is still in the text you chose. Add it to the coachee's names, or choose different moments.");
  const items = input.withDebrief ? ["summary", "extracts"] : ["extracts"];
  const [row] = await db.insert(supervisorShares).values({ coachId: actor.userId, supervisorId: inv.supervisorId, coacheeId: c.id, sessionId: s.id, items, extracts: idx, warningConfirmedAt: new Date() }).returning();
  await audit(db, { actorId: actor.userId, action: "share.extracts_created", entity: "supervisor_share", entityId: row!.id, coacheeId: c.id, ip: actor.ip, meta: { count: idx.length, to: inv.supervisorId } });
  return row!;
}
