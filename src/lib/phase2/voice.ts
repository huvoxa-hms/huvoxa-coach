import { randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { consents } from "@/lib/db/schema";
import type { AudioStorage } from "@/lib/pipeline/storage";
import type { TranscriptionProvider } from "@/lib/pipeline/transcription";
import type { Cipher } from "@/lib/security/crypto";
import { addNote, openAccess } from "./coachee-app";

/**
 * A coachee's own voice note or spoken reflection (spec s18). The audio is stored only long enough to be transcribed,
 * then deleted whether or not transcription worked. Only the text is kept, encrypted, like a typed note.
 * This records the coachee talking about a meeting. It never records the meeting itself.
 */
export const MAX_VOICE_BYTES = 20 * 1024 * 1024;
const OK_TYPES = ["audio/webm", "audio/mp4", "audio/mpeg", "audio/ogg", "audio/wav", "audio/x-m4a", "audio/aac"];

export async function voiceToNote(
  deps: { db: Db; cipher: Cipher; storage: AudioStorage; transcriber: TranscriptionProvider },
  token: string,
  input: { audio: Uint8Array; mime: string; kind: "note" | "reflection"; share: boolean },
) {
  const { db } = deps;
  const o = await openAccess(db, token);
  if (!o) throw new Error("This link is not valid any more. Ask your coach for a new one.");
  const mime = input.mime.split(";")[0]!.trim().toLowerCase();
  if (!OK_TYPES.includes(mime)) throw new Error("That audio type is not supported");
  if (input.audio.byteLength === 0) throw new Error("Nothing was recorded");
  if (input.audio.byteLength > MAX_VOICE_BYTES) throw new Error("That recording is too long. Keep it under a few minutes.");
  // Sending audio to the transcription service is AI use, so it needs the coachee's consent.
  const [c] = await db.select({ id: consents.id }).from(consents).where(and(eq(consents.coacheeId, o.coachee.id), eq(consents.kind, "ai_use"), isNull(consents.withdrawnAt))).limit(1);
  if (!c) throw new Error("Give your consent first, then you can use voice.");

  const key = `voice/${o.coachee.id}/${randomBytes(12).toString("hex")}`;
  let text: string;
  try {
    await deps.storage.put(key, input.audio, mime);
    const segs = await deps.transcriber.transcribe(await deps.storage.presignDownload(key));
    text = segs.map((s) => s.text.trim()).filter(Boolean).join(" ").trim();
  } finally {
    await deps.storage.delete(key).catch(() => undefined);
  }
  if (!text) throw new Error("I could not hear anything in that recording. Try again, a little closer to the microphone.");
  // A reflection is for the coach, so it is always shared. A voice note stays private unless the coachee sends it.
  await addNote(db, deps.cipher, token, { text, kind: "note", share: input.share || input.kind === "reflection", reflection: input.kind === "reflection" });
  return text;
}
