"use client";
import { useRef, useState } from "react";

/** A voice dropdown with a play button, so the coach can hear the voice before choosing it. */
export default function VoiceSelect({ name, defaultValue, voices }: { name: string; defaultValue: string; voices: readonly string[] }) {
  const [v, setV] = useState(defaultValue);
  const [state, setState] = useState<"idle" | "loading" | "playing" | "error">("idle");
  const a = useRef<HTMLAudioElement | null>(null);
  function play() {
    a.current?.pause();
    const el = new Audio(`/api/voice-sample/${v}`);
    a.current = el; setState("loading");
    el.onplaying = () => setState("playing"); el.onended = () => setState("idle"); el.onerror = () => setState("error");
    void el.play().catch(() => setState("error"));
  }
  return (
    <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "nowrap" }}>
      <select name={name} value={v} onChange={(e) => { setV(e.target.value); setState("idle"); }} aria-label="Voice">
        {voices.map((x) => <option key={x} value={x}>{x[0]!.toUpperCase() + x.slice(1)}</option>)}
      </select>
      <button type="button" className="btn ghost" onClick={play} disabled={state === "loading"} style={{ whiteSpace: "nowrap" }}>{state === "loading" ? "Loading…" : state === "playing" ? "Playing…" : "▶ Hear it"}</button>
      {state === "error" ? <span className="note" role="alert">Could not play.</span> : null}
    </div>
  );
}
