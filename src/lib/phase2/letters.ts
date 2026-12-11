import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coachBooks, coacheeLetters } from "@/lib/db/schema";
import type { Cipher } from "@/lib/security/crypto";
import { audit } from "@/lib/security/audit";
import { requireOwnCoachee, type Actor } from "@/lib/security/access";
import { openAccess } from "./coachee-app";

export type LetterKind = "welcome" | "closing";

export async function saveLetter(db: Db, cipher: Cipher, actor: Actor, coacheeId: string, kind: LetterKind, text: string, release: boolean) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const t = text.trim();
  if (t.length < 20) throw new Error("Write at least a few sentences");
  if (t.length > 4000) throw new Error("Keep the letter under 4000 characters");
  const [old] = await db.select().from(coacheeLetters).where(and(eq(coacheeLetters.coacheeId, c.id), eq(coacheeLetters.kind, kind))).limit(1);
  const releasedAt = release ? (old?.releasedAt ?? new Date()) : null;
  await db.insert(coacheeLetters).values({ coacheeId: c.id, kind, textEnc: cipher.encrypt(t), releasedAt })
    .onConflictDoUpdate({ target: [coacheeLetters.coacheeId, coacheeLetters.kind], set: { textEnc: cipher.encrypt(t), releasedAt } });
  await audit(db, { actorId: actor.userId, action: release ? "letter.released" : "letter.saved", entity: "coachee", entityId: c.id, coacheeId: c.id, meta: { kind } });
}

export async function lettersForCoach(db: Db, cipher: Cipher, actor: Actor, coacheeId: string) {
  const c = await requireOwnCoachee(db, actor, coacheeId);
  const rows = await db.select().from(coacheeLetters).where(eq(coacheeLetters.coacheeId, c.id));
  const get = (k: LetterKind) => { const r = rows.find((x) => x.kind === k); return r ? { text: cipher.decrypt(r.textEnc), released: !!r.releasedAt } : { text: "", released: false }; };
  return { welcome: get("welcome"), closing: get("closing") };
}

/** Coachee side: only released letters. */
export async function lettersForCoachee(db: Db, cipher: Cipher, token: string) {
  const o = await openAccess(db, token);
  if (!o) return { welcome: null as string | null, closing: null as string | null };
  const rows = await db.select().from(coacheeLetters).where(eq(coacheeLetters.coacheeId, o.coachee.id));
  const get = (k: LetterKind) => { const r = rows.find((x) => x.kind === k && x.releasedAt); return r ? cipher.decrypt(r.textEnc) : null; };
  return { welcome: get("welcome"), closing: get("closing") };
}

export async function setBook(db: Db, actor: Actor, b: { title: string; author: string; isbn: string; why: string }) {
  if (actor.role !== "coach") throw new Error("Only coaches can recommend a book");
  const title = b.title.trim().slice(0, 160), author = b.author.trim().slice(0, 120);
  if (!title || !author) throw new Error("Add the title and the author");
  const isbn = b.isbn.replace(/[^0-9Xx]/g, "").slice(0, 13) || null;
  await db.insert(coachBooks).values({ coachId: actor.userId, title, author, isbn, why: b.why.trim().slice(0, 600) || null });
}

export async function currentBook(db: Db, coachId: string) {
  const [b] = await db.select().from(coachBooks).where(eq(coachBooks.coachId, coachId)).orderBy(desc(coachBooks.createdAt)).limit(1);
  return b ? { title: b.title, author: b.author, isbn: b.isbn, why: b.why, month: b.createdAt } : null;
}

export async function bookForCoachee(db: Db, token: string) {
  const o = await openAccess(db, token);
  return o ? currentBook(db, o.access.coachId) : null;
}
