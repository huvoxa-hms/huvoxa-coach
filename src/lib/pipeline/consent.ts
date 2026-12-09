import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { consents, recordings, sessions } from "@/lib/db/schema";
import type { Actor } from "@/lib/security/access";
import { requireOwnSession } from "@/lib/security/access";
import { audit } from "@/lib/security/audit";
import { sha256Hex } from "@/lib/security/crypto";
import { deleteRecording } from "@/lib/retention/audio";
import type { AudioStorage } from "./storage";

export const CONSENT_FORM_VERSION = "2026-12-v1";

/**
 * What the coachee agrees to. It states what is recorded, where it is stored, who sees it, how the AI is used and how
 * to withdraw (spec s9). It also says redaction is strong but not perfect, and that de-identified material may be
 * discussed in supervision unless the coachee says no. Have it reviewed by a lawyer before launch (spec s22).
 */
export const CONSENT_TEXT = `I agree that this coaching session is recorded using the coach's device microphone.
The recording is sent to a transcription service and deleted straight after the transcript is made. No audio is kept.
My name, my company and other details that could identify me are replaced with neutral labels before any text goes to an AI service. This automatic process is strong but not perfect.
The de-identified transcript and the coach's notes are kept so feedback can be checked against what was said. Only my coach can see them.
My coach's sponsor view, if any, never shows session content.
De-identified material may be discussed with the coach's supervisor, unless I say no.
This is coaching, not therapy. The app is not a crisis or safety service. Confidentiality has the usual limits, such as a risk of serious harm.
I can pause the recording at any time, withdraw this consent at any time, and ask for everything held about me to be deleted.`;

export async function grantRecordingConsent(db: Db, actor: Actor, sessionId: string) {
  const s = await requireOwnSession(db, actor, sessionId);
  if (!["planned", "briefed"].includes(s.status)) throw new Error(`Consent cannot be recorded while the session is "${s.status}"`);
  const [c] = await db
    .insert(consents)
    .values({
      coacheeId: s.coacheeId, coachId: actor.userId, sessionId: s.id, kind: "recording",
      formVersion: CONSENT_FORM_VERSION, method: "in_room", textHash: sha256Hex(CONSENT_TEXT),
    })
    .returning();
  await db.update(sessions).set({ consentId: c!.id, status: "consented" }).where(eq(sessions.id, s.id));
  await audit(db, { actorId: actor.userId, action: "consent.granted", entity: "consent", entityId: c!.id, coacheeId: s.coacheeId, ip: actor.ip });
  return c!;
}

/** Withdrawal stops the session being recorded, deletes any audio, and keeps the session as notes-only. */
export async function withdrawConsent(db: Db, storage: AudioStorage, actor: Actor, sessionId: string) {
  const s = await requireOwnSession(db, actor, sessionId);
  if (!s.consentId) return;
  await db.update(consents).set({ withdrawnAt: new Date() }).where(eq(consents.id, s.consentId));
  const recs = await db.select({ id: recordings.id }).from(recordings).where(eq(recordings.sessionId, s.id));
  for (const r of recs) await deleteRecording(db, storage, r.id, "consent-withdrawn");
  await db.update(sessions).set({ status: "notes_only" }).where(eq(sessions.id, s.id));
  await audit(db, { actorId: actor.userId, action: "consent.withdrawn", entity: "consent", entityId: s.consentId, coacheeId: s.coacheeId, ip: actor.ip });
}
