import { createHmac, randomUUID } from "node:crypto";
import { Pool } from "@neondatabase/serverless";
import { createCipher, safeEqual, type Cipher } from "@/lib/security/crypto";

/**
 * Email addresses for reminders live HERE, in a separate database with its own login and its own encryption key.
 * A row holds only: kind, an opaque subject id from the main database, the encrypted address, and send/unsubscribe times.
 * No names, no coaching content. Losing the main database does not expose addresses, and the other way round.
 */
export type ContactKind = "coachee" | "rater";
export type Contact = { id: string; kind: ContactKind; subjectId: string; email: string; lastSentAt: Date | null; unsubscribed: boolean };

export interface ContactStore {
  put(kind: ContactKind, subjectId: string, email: string): Promise<void>;
  has(kind: ContactKind, subjectId: string): Promise<boolean>;
  get(kind: ContactKind, subjectIds: string[]): Promise<Contact[]>;
  removeSubjects(kind: ContactKind, subjectIds: string[]): Promise<void>;
  list(kind: ContactKind): Promise<Contact[]>;
  markSent(id: string, at: Date): Promise<void>;
  unsubscribe(id: string): Promise<boolean>;
}

export const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 254;

/** The unsubscribe link carries the contact id and a signature, so nothing needs to be stored to make it. */
export function unsubscribeToken(id: string, secret = process.env.CONTACTS_ENCRYPTION_KEY ?? ""): string {
  return `${id}.${createHmac("sha256", secret).update(`unsub:${id}`).digest("base64url").slice(0, 22)}`;
}
export function readUnsubscribeToken(token: string, secret = process.env.CONTACTS_ENCRYPTION_KEY ?? ""): string | null {
  const i = token.lastIndexOf(".");
  if (i < 1) return null;
  const id = token.slice(0, i);
  return safeEqual(unsubscribeToken(id, secret), token) ? id : null;
}

export class NeonContactStore implements ContactStore {
  private pool: Pool;
  constructor(url: string, private cipher: Cipher) { this.pool = new Pool({ connectionString: url }); }
  async put(kind: ContactKind, subjectId: string, email: string) {
    await this.pool.query(
      `insert into contacts (kind, subject_id, email_enc) values ($1,$2,$3)
       on conflict (kind, subject_id) do update set email_enc = excluded.email_enc, unsubscribed_at = null`,
      [kind, subjectId, this.cipher.encrypt(email.trim().toLowerCase())],
    );
  }
  async has(kind: ContactKind, subjectId: string) {
    const r = await this.pool.query(`select 1 from contacts where kind=$1 and subject_id=$2 limit 1`, [kind, subjectId]);
    return r.rowCount! > 0;
  }
  async get(kind: ContactKind, subjectIds: string[]) {
    if (!subjectIds.length) return [];
    const r = await this.pool.query(`select * from contacts where kind=$1 and subject_id = any($2::text[])`, [kind, subjectIds]);
    return r.rows.map((x) => ({ id: x.id as string, kind: x.kind as ContactKind, subjectId: x.subject_id as string, email: this.cipher.decrypt(x.email_enc as string), lastSentAt: x.last_sent_at as Date | null, unsubscribed: !!x.unsubscribed_at }));
  }
  async removeSubjects(kind: ContactKind, subjectIds: string[]) {
    if (subjectIds.length) await this.pool.query(`delete from contacts where kind=$1 and subject_id = any($2::text[])`, [kind, subjectIds]);
  }
  async list(kind: ContactKind) {
    const r = await this.pool.query(`select * from contacts where kind=$1 and unsubscribed_at is null`, [kind]);
    return r.rows.map((x) => ({ id: x.id as string, kind: x.kind as ContactKind, subjectId: x.subject_id as string, email: this.cipher.decrypt(x.email_enc as string), lastSentAt: x.last_sent_at as Date | null, unsubscribed: false }));
  }
  async markSent(id: string, at: Date) { await this.pool.query(`update contacts set last_sent_at=$2 where id=$1`, [id, at]); }
  async unsubscribe(id: string) {
    const r = await this.pool.query(`update contacts set unsubscribed_at=now() where id=$1`, [id]);
    return r.rowCount! > 0;
  }
}

/** Used in tests and when no contacts database is configured. Keeps everything in memory. */
export class MemoryContactStore implements ContactStore {
  rows: (Contact & { raw: string })[] = [];
  async put(kind: ContactKind, subjectId: string, email: string) {
    const e = this.rows.find((r) => r.kind === kind && r.subjectId === subjectId);
    if (e) { e.email = email.trim().toLowerCase(); e.unsubscribed = false; return; }
    this.rows.push({ id: randomUUID(), kind, subjectId, email: email.trim().toLowerCase(), lastSentAt: null, unsubscribed: false, raw: "" });
  }
  async has(kind: ContactKind, subjectId: string) { return this.rows.some((r) => r.kind === kind && r.subjectId === subjectId); }
  async get(kind: ContactKind, ids: string[]) { return this.rows.filter((r) => r.kind === kind && ids.includes(r.subjectId)); }
  async removeSubjects(kind: ContactKind, ids: string[]) { this.rows = this.rows.filter((r) => !(r.kind === kind && ids.includes(r.subjectId))); }
  async list(kind: ContactKind) { return this.rows.filter((r) => r.kind === kind && !r.unsubscribed); }
  async markSent(id: string, at: Date) { const r = this.rows.find((x) => x.id === id); if (r) r.lastSentAt = at; }
  async unsubscribe(id: string) { const r = this.rows.find((x) => x.id === id); if (!r) return false; r.unsubscribed = true; return true; }
}

let cached: ContactStore | undefined;
export function getContacts(): ContactStore {
  if (cached) return cached;
  const url = process.env.CONTACTS_DATABASE_URL, key = process.env.CONTACTS_ENCRYPTION_KEY;
  cached = url && key ? new NeonContactStore(url, createCipher(key)) : new MemoryContactStore();
  return cached;
}
export const contactsConfigured = () => !!(process.env.CONTACTS_DATABASE_URL && process.env.CONTACTS_ENCRYPTION_KEY);
export function setContactsForTests(s: ContactStore | undefined) { cached = s; }
