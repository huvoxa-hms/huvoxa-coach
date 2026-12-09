import { pipelineDeps } from "@/app/actions/common";
import { MAX_VOICE_BYTES, voiceToNote } from "@/lib/phase2/voice";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The coachee's own voice note or reflection. Auth is the private link token, re-checked inside. */
export async function POST(req: Request) {
  try {
    const f = await req.formData();
    const token = String(f.get("token") ?? "");
    const file = f.get("audio");
    if (!(file instanceof File)) return Response.json({ error: "No audio received" }, { status: 400 });
    if (file.size > MAX_VOICE_BYTES) return Response.json({ error: "That recording is too long" }, { status: 413 });
    const kind = f.get("kind") === "reflection" ? "reflection" : "note";
    const text = await voiceToNote(pipelineDeps(), token, { audio: new Uint8Array(await file.arrayBuffer()), mime: file.type || "audio/webm", kind, share: f.get("share") === "on" });
    return Response.json({ ok: true, text });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Something went wrong" }, { status: 400 });
  }
}
