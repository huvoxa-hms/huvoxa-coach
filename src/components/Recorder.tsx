"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  sessionId: string;
  start: (sessionId: string) => Promise<{ uploadUrl?: string; error?: string }>;
  finish: (sessionId: string, bytes: number, tags: { atSeconds: number; tag: string }[]) => Promise<{ ok: boolean; error?: string }>;
};

const TAGS = ["Commitment made", "Insight", "Personal topic"];
const mmss = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

/** Records on the device microphone only (spec s5). Audio goes straight to temporary storage and is deleted after transcription. */
export default function Recorder({ sessionId, start, finish }: Props) {
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "recording" | "paused" | "working" | "error">("idle");
  const [secs, setSecs] = useState(0);
  const [tags, setTags] = useState<{ atSeconds: number; tag: string }[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const secsRef = useRef(0);
  const tagsRef = useRef<typeof tags>([]);
  const uploadUrl = useRef<string>("");

  async function begin() {
    setMsg(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setPhase("error");
      return setMsg("The microphone is blocked. Allow microphone access for this site and try again.");
    }
    const r = await start(sessionId);
    if (!r.uploadUrl) {
      stream.getTracks().forEach((t) => t.stop());
      setPhase("error");
      return setMsg(r.error ?? "Could not start the recording");
    }
    uploadUrl.current = r.uploadUrl;
    chunks.current = [];
    const mr = new MediaRecorder(stream, MediaRecorder.isTypeSupported("audio/webm") ? { mimeType: "audio/webm" } : undefined);
    mr.ondataavailable = (e) => e.data.size > 0 && chunks.current.push(e.data);
    mr.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      void upload();
    };
    mr.start(1000);
    rec.current = mr;
    secsRef.current = 0;
    timer.current = setInterval(() => {
      if (mr.state === "recording") {
        secsRef.current += 1;
        setSecs(secsRef.current);
      }
    }, 1000);
    setPhase("recording");
  }

  async function upload() {
    setPhase("working");
    try {
      const blob = new Blob(chunks.current, { type: "audio/webm" });
      const put = await fetch(uploadUrl.current, { method: "PUT", headers: { "Content-Type": "audio/webm" }, body: blob });
      if (!put.ok) throw new Error("The upload failed. Check your connection and the storage settings.");
      const res = await finish(sessionId, blob.size, tagsRef.current);
      if (!res.ok) throw new Error(res.error ?? "Processing failed");
      router.refresh();
    } catch (e) {
      setPhase("error");
      setMsg((e as Error).message);
    }
  }

  /** Upload a recording made elsewhere (phone, Teams, Zoom). Same path as live recording: temporary store, transcribe, delete. */
  async function uploadFile(file: File) {
    setMsg(null);
    if (!file.type.startsWith("audio/") && !file.type.startsWith("video/")) {
      setPhase("error");
      return setMsg("Choose an audio file (mp3, m4a, wav, webm) or a video recording.");
    }
    if (file.size > 500 * 1024 * 1024) {
      setPhase("error");
      return setMsg("That file is over 500 MB. Export the audio only and try again.");
    }
    setPhase("working");
    const r = await start(sessionId);
    if (!r.uploadUrl) {
      setPhase("error");
      return setMsg(r.error ?? "Could not start the upload");
    }
    uploadUrl.current = r.uploadUrl;
    try {
      // The storage address is signed for one content type. The transcriber detects the real format from the audio itself.
      const put = await fetch(r.uploadUrl, { method: "PUT", headers: { "Content-Type": "audio/webm" }, body: file });
      if (!put.ok) throw new Error("The upload failed. Check your connection and the storage settings.");
      const res = await finish(sessionId, file.size, []);
      if (!res.ok) throw new Error(res.error ?? "Processing failed");
      router.refresh();
    } catch (e) {
      setPhase("error");
      setMsg((e as Error).message);
    }
  }

  function stop() {
    if (timer.current) clearInterval(timer.current);
    rec.current?.stop();
  }
  function pause() {
    if (!rec.current) return;
    if (rec.current.state === "recording") { rec.current.pause(); setPhase("paused"); }
    else { rec.current.resume(); setPhase("recording"); }
  }
  function tag(t: string) {
    const next = [...tagsRef.current, { atSeconds: secsRef.current, tag: t }];
    tagsRef.current = next;
    setTags(next);
  }

  if (phase === "idle" || phase === "error") {
    return (
      <div>
        {msg ? <div className="alert bad" role="alert">{msg}</div> : null}
        <div className="row">
          <button className="btn" onClick={begin}>Start recording</button>
          <label className="btn ghost" style={{ cursor: "pointer" }}>
            Upload a recording
            <input type="file" accept="audio/*,video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadFile(f); e.target.value = ""; }} />
          </label>
        </div>
        <p className="note">Uses this device&apos;s microphone. Keep this tab open until the session ends and processing finishes. Already have a recording? Upload it instead. The file is deleted after transcription, the same as a live recording.</p>
      </div>
    );
  }
  if (phase === "working") return <p role="status">Uploaded. Processing continues in the background.</p>;
  return (
    <div>
      <div className="row" style={{ marginBottom: 12 }}>
        <span aria-hidden style={{ width: 12, height: 12, borderRadius: "50%", background: phase === "recording" ? "var(--bad)" : "var(--mute)" }} />
        <span style={{ fontVariantNumeric: "tabular-nums", fontSize: 26, fontFamily: "var(--f-head)" }}>{mmss(secs)}</span>
        <button className="btn ghost" onClick={pause}>{phase === "recording" ? "Pause" : "Resume"}</button>
        <button className="btn" onClick={stop}>End session</button>
      </div>
      <p className="note">Tag moments as they happen. They feed the debrief.</p>
      <div className="row">{TAGS.map((t) => <button key={t} className="btn ghost" onClick={() => tag(t)}>{t}</button>)}</div>
      <ul className="clean" style={{ marginTop: 8 }}>{tags.map((t, i) => <li key={i}>{mmss(t.atSeconds)} {t.tag}</li>)}</ul>
    </div>
  );
}
