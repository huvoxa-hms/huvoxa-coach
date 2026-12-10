import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { coachees } from "@/lib/db/schema";
import type { Cipher } from "@/lib/security/crypto";
import { openAccess } from "@/lib/phase2/coachee-app";
import { audit } from "@/lib/security/audit";

const OK = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const MAX = 150_000; // characters. The browser shrinks the picture to about 256 pixels first.

/** The coachee sets their own picture from their app. It is stored encrypted and shown only to their coach. */
export async function setPhoto(db: Db, cipher: Cipher, token: string, dataUrl: string) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more.");
  if (!OK.test(dataUrl) || dataUrl.length > MAX) throw new Error("That picture could not be used. Choose a normal photo.");
  await db.update(coachees).set({ photoEnc: cipher.encrypt(dataUrl) }).where(eq(coachees.id, o.coachee.id));
  await audit(db, { actorId: `coachee:${o.coachee.id}`, action: "coachee.photo_set", entity: "coachee", entityId: o.coachee.id, coacheeId: o.coachee.id });
}

export async function removePhoto(db: Db, token: string) {
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more.");
  await db.update(coachees).set({ photoEnc: null }).where(eq(coachees.id, o.coachee.id));
}

export const photoOf = (cipher: Cipher, c: { photoEnc: string | null }): string | null => {
  if (!c.photoEnc) return null;
  try { return cipher.decrypt(c.photoEnc); } catch { return null; }
};
