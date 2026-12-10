import { and, desc, eq, gte } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { contactRequests } from "@/lib/db/schema";
import type { Cipher } from "@/lib/security/crypto";
import { sha256Hex } from "@/lib/security/crypto";

export const KINDS = [
  ["find_coach", "I am looking for a coach"],
  ["coach_access", "I am a coach and want access or a demo"],
  ["other", "Something else"],
] as const;
export const MODES = [
  ["online", "Online (video call)"],
  ["in_person", "In person"],
  ["either", "Either is fine"],
] as const;
export const TOPICS = ["Leadership", "Career change or next step", "Performance and results", "Communication and relationships", "Confidence and decision-making", "Work-life balance", "Something else"] as const;

export type ContactInput = {
  kind: string; name: string; email: string; phone?: string; country?: string; city?: string; mode?: string;
  language?: string; topic?: string; message?: string; org?: string; agreed: boolean; honeypot?: string;
};
export type ContactPayload = Omit<ContactInput, "kind" | "mode" | "agreed" | "honeypot">;

const looksLikeEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const clip = (s: string | undefined, n: number) => (s ?? "").trim().slice(0, n);

/** Stores an enquiry. A filled hidden field means a bot: we pretend it worked and store nothing. */
export async function submitContact(db: Db, cipher: Cipher, input: ContactInput): Promise<{ ok: true }> {
  if (input.honeypot) return { ok: true };
  if (!KINDS.some(([k]) => k === input.kind)) throw new Error("Choose what this is about");
  const name = clip(input.name, 120), email = clip(input.email, 200).toLowerCase();
  if (name.length < 2) throw new Error("Please tell us your name");
  if (!looksLikeEmail(email)) throw new Error("That does not look like an email address");
  if (!input.agreed) throw new Error("Please tick the box so we may reply to you");
  const findCoach = input.kind === "find_coach";
  if (findCoach) {
    if (!MODES.some(([k]) => k === input.mode)) throw new Error("Choose online, in person or either");
    if (clip(input.country, 80).length < 2) throw new Error("Tell us your country so we can look for the right coach");
  }
  const message = clip(input.message, 2000);
  if (!findCoach && message.length < 5) throw new Error("Write us a line or two");
  // At most 3 enquiries per email address per hour.
  const emailHash = sha256Hex(email);
  const recent = await db.select({ id: contactRequests.id }).from(contactRequests).where(and(eq(contactRequests.emailHash, emailHash), gte(contactRequests.createdAt, new Date(Date.now() - 3_600_000))));
  if (recent.length >= 3) throw new Error("We already have your messages. We will reply soon.");
  const payload: ContactPayload = {
    name, email, phone: clip(input.phone, 40), country: clip(input.country, 80), city: clip(input.city, 80),
    language: clip(input.language, 60), topic: clip(input.topic, 80), message, org: clip(input.org, 120),
  };
  await db.insert(contactRequests).values({ kind: input.kind, mode: findCoach ? input.mode! : null, payloadEnc: cipher.encrypt(JSON.stringify(payload)), emailHash });
  return { ok: true };
}

/** For the administrator. */
export async function listContactRequests(db: Db, cipher: Cipher) {
  const rows = await db.select().from(contactRequests).orderBy(desc(contactRequests.createdAt)).limit(100);
  return rows.map((r) => ({ id: r.id, kind: r.kind, mode: r.mode, status: r.status, at: r.createdAt, ...(JSON.parse(cipher.decrypt(r.payloadEnc)) as ContactPayload) }));
}
export async function setContactStatus(db: Db, id: string, status: "new" | "handled") {
  await db.update(contactRequests).set({ status }).where(eq(contactRequests.id, id));
}
