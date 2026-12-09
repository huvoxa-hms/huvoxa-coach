import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, makeCoach, makeCoachee, testCipher } from "./helpers";
import { sessions, transcripts } from "@/lib/db/schema";
import { MemoryStorage } from "@/lib/pipeline/storage";
import { assignSpeakers, DeepgramTranscription, MockTranscription } from "@/lib/pipeline/transcription";
import { buildDraft, confirmSpeakers, type PipelineDeps } from "@/lib/pipeline/process";

describe("Deepgram adapter", () => {
  it("always opts out of model improvement, asks for speaker labels, and maps utterances", async () => {
    let url = ""; let init: RequestInit | undefined;
    const fake = (async (u: string, i: RequestInit) => { url = u; init = i; return new Response(JSON.stringify({ results: { utterances: [{ start: 1.5, transcript: " Hello there. ", speaker: 0 }, { start: 4, transcript: "Hi.", speaker: 1 }, { start: 6, transcript: "  ", speaker: 1 }] } })); }) as unknown as typeof fetch;
    const segs = await new DeepgramTranscription("key123", fake).transcribe("https://signed.example/audio");
    const q = new URL(url).searchParams;
    expect(q.get("mip_opt_out")).toBe("true");
    expect(q.get("diarize")).toBe("true");
    expect((init!.headers as Record<string, string>).Authorization).toBe("Token key123");
    expect(JSON.parse(init!.body as string)).toEqual({ url: "https://signed.example/audio" });
    expect(segs).toEqual([{ startSec: 1.5, text: "Hello there.", speakerIndex: 0 }, { startSec: 4, text: "Hi.", speakerIndex: 1 }]);
  });
  it("fails clearly on errors, missing key and empty results", async () => {
    await expect(new DeepgramTranscription("k", (async () => new Response("no", { status: 401 })) as unknown as typeof fetch).transcribe("u")).rejects.toThrow(/401/);
    await expect(new DeepgramTranscription("").transcribe("u")).rejects.toThrow(/KEY/);
    await expect(new DeepgramTranscription("k", (async () => new Response("{}")) as unknown as typeof fetch).transcribe("u")).rejects.toThrow(/no utterances/);
  });
});

describe("speaker confirmation by voice", () => {
  it("asks once per voice and applies the choice to every line of that voice", async () => {
    const db = await createTestDb();
    const cipher = testCipher();
    const coach = await makeCoach(db);
    const coacheeId = await makeCoachee(db, cipher, coach.id);
    const [s] = await db.insert(sessions).values({ coachId: coach.id, coacheeId, number: 1 }).returning();
    const deps: PipelineDeps = { db, cipher, storage: new MemoryStorage(), transcriber: new MockTranscription() };
    const { segments, needsConfirmation } = assignSpeakers([
      { startSec: 0, text: "How are you?", speakerIndex: 0 }, { startSec: 3, text: "Fine.", speakerIndex: 1 },
      { startSec: 6, text: "What matters most?", speakerIndex: 0 }, { startSec: 9, text: "The team.", speakerIndex: 1 },
    ]);
    expect(needsConfirmation).toBe(true);
    expect(segments.every((x) => x.speaker === "unknown")).toBe(true);
    await db.insert(transcripts).values({ sessionId: s!.id, rawEnc: cipher.encryptJson(segments) });
    await buildDraft(deps, coacheeId, s!.id, segments);
    await confirmSpeakers(deps, coach.actor, s!.id, {}, { 0: "coach", 1: "coachee" });
    const [t] = await db.select().from(transcripts).where(eq(transcripts.sessionId, s!.id));
    const raw = cipher.decryptJson<{ speaker: string }[]>(t!.rawEnc!);
    expect(raw.map((x) => x.speaker)).toEqual(["coach", "coachee", "coach", "coachee"]);
  });
});
