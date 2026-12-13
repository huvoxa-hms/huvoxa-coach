import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { billingProfiles, coachees, invoices, sessions, user } from "@/lib/db/schema";
import type { Cipher } from "@/lib/security/crypto";
import { audit } from "@/lib/security/audit";
import { requireOwnCoachee, requireOwnSession, type Actor } from "@/lib/security/access";
import { sendEmail } from "@/lib/email";

/**
 * The coach's own invoicing (the coach runs their own business; Huvoxa sets no prices here).
 * Everything personal is stored encrypted. Issued invoices are immutable snapshots.
 */
export type Field = { label: string; value: string };
export type ProfileData = {
  businessName: string; address: string; email: string; bank: string; taxNumber: string;
  fixedFields: Field[]; askFields: string[]; note: string;
};
export type InvoiceTo = { name: string; details: string; email: string; tax: string };

export const EMPTY_PROFILE: ProfileData = { businessName: "", address: "", email: "", bank: "", taxNumber: "", fixedFields: [], askFields: [], note: "" };

export async function getProfile(db: Db, cipher: Cipher, coachId: string) {
  const [p] = await db.select().from(billingProfiles).where(eq(billingProfiles.coachId, coachId)).limit(1);
  if (!p) return { currency: "AED", prefix: "INV", nextNumber: 1, data: EMPTY_PROFILE, saved: false };
  return { currency: p.currency, prefix: p.prefix, nextNumber: p.nextNumber, data: { ...EMPTY_PROFILE, ...(JSON.parse(cipher.decrypt(p.dataEnc)) as Partial<ProfileData>) }, saved: true };
}

export async function saveProfile(db: Db, cipher: Cipher, actor: Actor, input: { currency: string; prefix: string; data: ProfileData }) {
  const currency = input.currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Use a three-letter currency code, for example AED or USD");
  const prefix = input.prefix.trim().replace(/[^A-Za-z0-9-]/g, "").slice(0, 10) || "INV";
  const d = input.data;
  const clean: ProfileData = {
    businessName: d.businessName.trim().slice(0, 120), address: d.address.trim().slice(0, 400), email: d.email.trim().slice(0, 200),
    bank: d.bank.trim().slice(0, 600), taxNumber: d.taxNumber.trim().slice(0, 60), note: d.note.trim().slice(0, 400),
    fixedFields: d.fixedFields.filter((f) => f.label.trim()).slice(0, 10).map((f) => ({ label: f.label.trim().slice(0, 60), value: f.value.trim().slice(0, 200) })),
    askFields: d.askFields.map((x) => x.trim()).filter(Boolean).slice(0, 6).map((x) => x.slice(0, 60)),
  };
  if (!clean.businessName) throw new Error("Add the name the invoice is from");
  const dataEnc = cipher.encrypt(JSON.stringify(clean));
  await db.insert(billingProfiles).values({ coachId: actor.userId, currency, prefix, dataEnc }).onConflictDoUpdate({ target: billingProfiles.coachId, set: { currency, prefix, dataEnc } });
  await audit(db, { actorId: actor.userId, action: "billing.profile_saved", entity: "billing_profile", entityId: actor.userId });
}

export async function setBillable(db: Db, actor: Actor, sessionId: string, billable: boolean, amount: number | null) {
  const s = await requireOwnSession(db, actor, sessionId);
  if (s.invoiceId) throw new Error("This session is already on an invoice");
  let cents: number | null = null;
  if (billable) {
    if (amount === null || !Number.isFinite(amount) || amount < 0 || amount > 1_000_000) throw new Error("Enter the price for this session");
    cents = Math.round(amount * 100);
  }
  await db.update(sessions).set({ billable, amountCents: billable ? cents : null, paidAt: billable ? s.paidAt : null }).where(eq(sessions.id, sessionId));
}

export async function markPaid(db: Db, actor: Actor, sessionIds: string[], paid: boolean) {
  if (sessionIds.length === 0) throw new Error("Tick at least one session");
  await db.update(sessions).set({ paidAt: paid ? new Date() : null }).where(and(inArray(sessions.id, sessionIds), eq(sessions.coachId, actor.userId), eq(sessions.billable, true)));
  await audit(db, { actorId: actor.userId, action: paid ? "billing.marked_paid" : "billing.marked_unpaid", entity: "session", entityId: sessionIds[0]!, meta: { count: sessionIds.length } });
}

export async function saveInvoiceTo(db: Db, cipher: Cipher, actor: Actor, coacheeId: string, to: InvoiceTo) {
  await requireOwnCoachee(db, actor, coacheeId);
  const clean: InvoiceTo = { name: to.name.trim().slice(0, 160), details: to.details.trim().slice(0, 500), email: to.email.trim().slice(0, 200), tax: to.tax.trim().slice(0, 60) };
  if (clean.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean.email)) throw new Error("That email address does not look right");
  const empty = !clean.name && !clean.details && !clean.email && !clean.tax;
  await db.update(coachees).set({ invoiceToEnc: empty ? null : cipher.encrypt(JSON.stringify(clean)) }).where(eq(coachees.id, coacheeId));
}

export async function setInvoicingEnabled(db: Db, actor: Actor, coacheeId: string, enabled: boolean) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  await db.update(coachees).set({ invoicingEnabled: enabled }).where(eq(coachees.id, c.id));
  await audit(db, { actorId: actor.userId, action: "billing.coachee_invoicing_set", entity: "coachee", entityId: c.id, coacheeId: c.id, ip: actor.ip, meta: { enabled } });
}

export async function getInvoiceTo(db: Db, cipher: Cipher, actor: Actor, coacheeId: string): Promise<InvoiceTo> {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  return c.invoiceToEnc ? (JSON.parse(cipher.decrypt(c.invoiceToEnc)) as InvoiceTo) : { name: "", details: "", email: "", tax: "" };
}

export type BillRow = { id: string; coacheeId: string; coachee: string; number: number; when: Date; amountCents: number; paidAt: Date | null; invoiceId: string | null };

/** Billable sessions, optionally for one coachee and/or a date range. */
export async function billable(db: Db, actor: Actor, opts: { coacheeId?: string; from?: Date; to?: Date } = {}): Promise<BillRow[]> {
  const rows = await db.select({ s: sessions, label: coachees.label }).from(sessions).innerJoin(coachees, eq(coachees.id, sessions.coacheeId))
    .where(and(eq(sessions.coachId, actor.userId), eq(sessions.billable, true), isNull(coachees.deletedAt), opts.coacheeId ? eq(sessions.coacheeId, opts.coacheeId) : undefined))
    .orderBy(asc(sessions.scheduledAt), asc(sessions.number));
  return rows.map((r) => ({ id: r.s.id, coacheeId: r.s.coacheeId, coachee: r.label, number: r.s.number, when: r.s.scheduledAt ?? r.s.createdAt, amountCents: r.s.amountCents ?? 0, paidAt: r.s.paidAt, invoiceId: r.s.invoiceId }))
    .filter((r) => (!opts.from || r.when >= opts.from) && (!opts.to || r.when <= opts.to));
}

export const money = (cents: number, currency: string) => `${currency} ${(cents / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export type Snapshot = {
  number: string; issuedOn: string; currency: string; from: ProfileData; to: InvoiceTo;
  lines: { description: string; amountCents: number }[]; totalCents: number; asked: Field[];
};

export async function createInvoice(db: Db, cipher: Cipher, actor: Actor, input: { coacheeId: string; sessionIds: string[]; asked: Field[] }) {
  const c = await requireOwnCoachee(db, actor, input.coacheeId);
  const profile = await getProfile(db, cipher, actor.userId);
  if (!profile.saved) throw new Error("Set up your invoice details first");
  const rows = (await billable(db, actor, { coacheeId: c.id })).filter((r) => input.sessionIds.includes(r.id));
  if (rows.length === 0) throw new Error("Tick the sessions to invoice");
  if (rows.some((r) => r.invoiceId)) throw new Error("One of those sessions is already on an invoice");
  for (const q of profile.data.askFields) if (!input.asked.find((a) => a.label === q)?.value.trim()) throw new Error(`Please fill in: ${q}`);
  const to = await getInvoiceTo(db, cipher, actor, c.id);
  const total = rows.reduce((a, r) => a + r.amountCents, 0);
  // Take the next number atomically.
  const [bumped] = await db.update(billingProfiles).set({ nextNumber: sql`${billingProfiles.nextNumber} + 1` }).where(eq(billingProfiles.coachId, actor.userId)).returning({ n: billingProfiles.nextNumber });
  const number = `${profile.prefix}-${String((bumped?.n ?? 2) - 1).padStart(4, "0")}`;
  const snap: Snapshot = {
    number, issuedOn: new Date().toISOString().slice(0, 10), currency: profile.currency, from: profile.data, to,
    lines: rows.map((r) => ({ description: `Coaching session ${r.number}, ${r.when.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`, amountCents: r.amountCents })),
    totalCents: total, asked: input.asked.filter((a) => a.value.trim()).map((a) => ({ label: a.label, value: a.value.trim().slice(0, 200) })),
  };
  const [inv] = await db.insert(invoices).values({ coachId: actor.userId, coacheeId: c.id, number, currency: profile.currency, totalCents: total, snapshotEnc: cipher.encrypt(JSON.stringify(snap)) }).returning({ id: invoices.id });
  await db.update(sessions).set({ invoiceId: inv!.id }).where(inArray(sessions.id, rows.map((r) => r.id)));
  await audit(db, { actorId: actor.userId, action: "invoice.created", entity: "invoice", entityId: inv!.id, coacheeId: c.id });
  return inv!.id;
}

export async function getInvoice(db: Db, cipher: Cipher, actor: Actor, invoiceId: string) {
  const [i] = await db.select().from(invoices).where(and(eq(invoices.id, invoiceId), eq(invoices.coachId, actor.userId))).limit(1);
  if (!i) throw new Error("Invoice not found");
  return { row: i, snap: JSON.parse(cipher.decrypt(i.snapshotEnc)) as Snapshot };
}

export async function listInvoices(db: Db, cipher: Cipher, actor: Actor) {
  const rows = await db.select().from(invoices).where(eq(invoices.coachId, actor.userId)).orderBy(sql`${invoices.createdAt} desc`).limit(100);
  return rows.map((r) => ({ id: r.id, number: r.number, currency: r.currency, totalCents: r.totalCents, sentAt: r.sentAt, createdAt: r.createdAt, to: (JSON.parse(cipher.decrypt(r.snapshotEnc)) as Snapshot).to.name }));
}

export function invoiceText(s: Snapshot): string {
  const L = [`INVOICE ${s.number}`, `Date: ${s.issuedOn}`, "", `From: ${s.from.businessName}`, s.from.address, s.from.taxNumber ? `Tax number: ${s.from.taxNumber}` : "",
    ...s.from.fixedFields.map((f) => `${f.label}: ${f.value}`), "", `To: ${s.to.name || "Client"}`, s.to.details, s.to.tax ? `Tax number: ${s.to.tax}` : "",
    ...s.asked.map((f) => `${f.label}: ${f.value}`), "", ...s.lines.map((l) => `${l.description}   ${money(l.amountCents, s.currency)}`), "", `TOTAL: ${money(s.totalCents, s.currency)}`, "",
    s.from.bank ? `Payment details:\n${s.from.bank}` : "", s.from.note].filter((x) => x !== undefined);
  return L.join("\n").replace(/\n{3,}/g, "\n\n");
}

/** Emails the invoice to the invoice-to address with a copy to the coach. Invoices are always emailed, never printed. */
export async function sendInvoice(db: Db, cipher: Cipher, actor: Actor, invoiceId: string) {
  const { row, snap } = await getInvoice(db, cipher, actor, invoiceId);
  if (!snap.to.email) throw new Error("Add an invoice email address for this coachee first");
  const [u] = await db.select({ email: user.email }).from(user).where(eq(user.id, actor.userId)).limit(1);
  const text = invoiceText(snap);
  await sendEmail({ to: snap.to.email, subject: `Invoice ${snap.number} from ${snap.from.businessName}`, text });
  if (u?.email) await sendEmail({ to: u.email, subject: `Copy: invoice ${snap.number}`, text });
  await db.update(invoices).set({ sentAt: new Date() }).where(eq(invoices.id, row.id));
  await audit(db, { actorId: actor.userId, action: "invoice.sent", entity: "invoice", entityId: row.id, coacheeId: row.coacheeId });
}

/** Statement text for a coachee and period: sessions, paid and outstanding. */
export function statementText(coachee: string, rows: BillRow[], currency: string, label: string) {
  const paid = rows.filter((r) => r.paidAt).reduce((a, r) => a + r.amountCents, 0);
  const total = rows.reduce((a, r) => a + r.amountCents, 0);
  return [`STATEMENT ${label}`, `Client: ${coachee}`, "", ...rows.map((r) => `Session ${r.number}, ${r.when.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}   ${money(r.amountCents, currency)}   ${r.paidAt ? "PAID" : "outstanding"}`), "", `Total: ${money(total, currency)}`, `Paid: ${money(paid, currency)}`, `Outstanding: ${money(total - paid, currency)}`].join("\n");
}

/** The coachee updates the same invoice details from their own app. */
export async function saveInvoiceToByToken(db: Db, cipher: Cipher, token: string, to: InvoiceTo) {
  const { openAccess } = await import("@/lib/phase2/coachee-app");
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  const clean: InvoiceTo = { name: to.name.trim().slice(0, 160), details: to.details.trim().slice(0, 500), email: to.email.trim().slice(0, 200), tax: to.tax.trim().slice(0, 60) };
  if (clean.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean.email)) throw new Error("That email address does not look right");
  const empty = !clean.name && !clean.details && !clean.email && !clean.tax;
  await db.update(coachees).set({ invoiceToEnc: empty ? null : cipher.encrypt(JSON.stringify(clean)) }).where(eq(coachees.id, o.coachee.id));
}

export async function myInvoiceTo(db: Db, cipher: Cipher, token: string): Promise<InvoiceTo> {
  const { openAccess } = await import("@/lib/phase2/coachee-app");
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  return o.coachee.invoiceToEnc ? (JSON.parse(cipher.decrypt(o.coachee.invoiceToEnc)) as InvoiceTo) : { name: "", details: "", email: "", tax: "" };
}
