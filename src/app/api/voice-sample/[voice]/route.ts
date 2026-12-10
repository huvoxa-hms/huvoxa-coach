import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { voiceSamples } from "@/lib/db/schema";
import { requireCoach } from "@/lib/auth/session";
import { VOICES } from "@/lib/rehearsal/service";

export const dynamic = "force-dynamic";

/** A short spoken sample of one AI voice. Made once with OpenAI, then kept in our database. Coaches only. */
export async function GET(_req: Request, { params }: { params: Promise<{ voice: string }> }) {
  await requireCoach();
  const { voice } = await params;
  if (!(VOICES as readonly string[]).includes(voice)) return new Response("Unknown voice", { status: 404 });
  const db = getDb();
  let [row] = await db.select().from(voiceSamples).where(eq(voiceSamples.voice, voice)).limit(1);
  if (!row) {
    const key = process.env.OPENAI_API_KEY;
    if (!key) return new Response("Voice samples need the OpenAI key", { status: 503 });
    const name = voice[0]!.toUpperCase() + voice.slice(1);
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: process.env.OPENAI_TTS_MODEL || "gpt-4o-mini-tts", voice, input: `Hi, my name is ${name}, and I look forward to chatting with you.`, response_format: "mp3" }),
    });
    if (!res.ok) return new Response(`The voice service said no (${res.status})`, { status: 502 });
    const b64 = Buffer.from(await res.arrayBuffer()).toString("base64");
    await db.insert(voiceSamples).values({ voice, audioB64: b64, mime: "audio/mpeg" }).onConflictDoNothing();
    [row] = await db.select().from(voiceSamples).where(eq(voiceSamples.voice, voice)).limit(1);
  }
  if (!row) return new Response("Not available", { status: 500 });
  return new Response(Buffer.from(row.audioB64, "base64"), { headers: { "Content-Type": row.mime, "Cache-Control": "private, max-age=86400" } });
}
