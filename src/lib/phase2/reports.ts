import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coacheeReports, coachees } from "@/lib/db/schema";
import type { Cipher } from "@/lib/security/crypto";
import { audit } from "@/lib/security/audit";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";
import { openAccess } from "./coachee-app";

export const MAX_REPORT_CHARS = 40_000;
const need = async (db: Db, token: string) => {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  return o;
};

export async function addReport(db: Db, cipher: Cipher, token: string, title: string, text: string, share: boolean) {
  const o = await need(db, token);
  const t = title.trim().slice(0, 120), body = text.trim().slice(0, MAX_REPORT_CHARS);
  if (!t) throw new Error("Give the report a name");
  if (body.length < 50) throw new Error("We could not read any text in that file. Is it a scanned image? Try a PDF saved from the original.");
  await db.insert(coacheeReports).values({ coacheeId: o.coachee.id, title: t, textEnc: cipher.encrypt(body), sharedAt: share ? new Date() : null });
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: "coachee_report.added", entity: "coachee", entityId: o.coachee.id, coacheeId: o.coachee.id });
}

export async function myReports(db: Db, token: string) {
  const o = await need(db, token);
  const rows = await db.select().from(coacheeReports).where(eq(coacheeReports.coacheeId, o.coachee.id)).orderBy(desc(coacheeReports.createdAt));
  return rows.map((r) => ({ id: r.id, title: r.title, shared: !!r.sharedAt, at: r.createdAt }));
}

export async function setReportShared(db: Db, token: string, reportId: string, shared: boolean) {
  const o = await need(db, token);
  await db.update(coacheeReports).set({ sharedAt: shared ? new Date() : null }).where(and(eq(coacheeReports.id, reportId), eq(coacheeReports.coacheeId, o.coachee.id)));
}

export async function deleteReport(db: Db, token: string, reportId: string) {
  const o = await need(db, token);
  await db.delete(coacheeReports).where(and(eq(coacheeReports.id, reportId), eq(coacheeReports.coacheeId, o.coachee.id)));
}

/** Coach side: only the reports the coachee released. */
export async function sharedReports(db: Db, cipher: Cipher, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const rows = await db.select().from(coacheeReports).where(eq(coacheeReports.coacheeId, c.id)).orderBy(desc(coacheeReports.createdAt));
  return rows.filter((r) => r.sharedAt).map((r) => ({ id: r.id, title: r.title, text: cipher.decrypt(r.textEnc), at: r.createdAt }));
}

export async function saveMyProfile(db: Db, token: string, preferredName: string) {
  const o = await need(db, token);
  const n = preferredName.trim().slice(0, 40);
  await db.update(coachees).set({ preferredName: n || null }).where(eq(coachees.id, o.coachee.id));
}

/** For the AI: raw texts of reports the coachee released. The caller must de-identify them before sending. */
export async function sharedReportTexts(db: Db, cipher: Cipher, coacheeId: string) {
  const rows = await db.select().from(coacheeReports).where(eq(coacheeReports.coacheeId, coacheeId)).orderBy(desc(coacheeReports.createdAt)).limit(5);
  return rows.filter((r) => r.sharedAt).map((r) => cipher.decrypt(r.textEnc));
}
