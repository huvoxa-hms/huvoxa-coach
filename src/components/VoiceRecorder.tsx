"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const MAX_SEC = 180;

/** Records the coachee's own voice in the browser, sends it, and shows the text. Audio is deleted on the server right after transcription. */
export default function VoiceRecorder({ token, kind, label }: { token: string; kind: "note" | "reflection"; label: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "recording" | "sending">("idle");
  const [sec, setSec] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [share, setShare] = useState(false);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); rec.current?.stream.getTracks().forEach((t) => t.stop()); }, []);

  async function start() {
    setMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      chunks.current = [];
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setState("sending");
        const blob = new Blob(chunks.current, { type: r.mimeType || "audio/webm" });
        const f = new FormData();
        f.set("token", token); f.set("kind", kind); if (share) f.set("share", "on");
        f.set("audio", new File([blob], "voice", { type: blob.type }));
        try {
          const res = await fetch("/api/me/voice", { method: "POST", body: f });
          const j = (await res.json()) as { ok?: boolean; error?: string };
          if (!res.ok) throw new Error(j.error ?? "Could not save that");
          setMsg("Saved."); router.refresh();
        } catch (e) { setMsg(e instanceof Error ? e.message : "Could not save that"); }
        setState("idle");
      };
      rec.current = r; r.start(); setSec(0); setState("recording");
      timer.current = setInterval(() => setSec((s) => { if (s + 1 >= MAX_SEC) stop(); return s + 1; }), 1000);
    } catch { setMsg("The microphone is blocked. Allow it in your browser settings, or type instead."); }
  }
  function stop() { if (timer.current) clearInterval(timer.current); if (rec.current?.state === "recording") rec.current.stop(); }
  const mm = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  return (
    <div style={{ marginTop: 12 }}>
      {kind === "note" ? <label className="f"><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /> Send this to my coach</label> : null}
      <div className="row" style={{ marginTop: 6 }}>
        {state === "idle" ? <button type="button" className="btn ghost" onClick={start}>{label}</button> : null}
        {state === "recording" ? <button type="button" className="btn" onClick={stop}>Stop and save ({mm})</button> : null}
        {state === "sending" ? <span className="note" role="status">Turning your voice into text...</span> : null}
      </div>
      {msg ? <p className="note" role="status">{msg}</p> : null}
    </div>
  );
}
