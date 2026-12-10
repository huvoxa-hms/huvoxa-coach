"use client";
import { useEffect, useRef, useState } from "react";
import MatrixFace, { type FaceLive } from "./MatrixFace";
import ParticleFace from "./ParticleFace";

/** Try the face without any voice service. The microphone drives "listening" and the phone's own voice drives "speaking". Nothing leaves the device. */
export default function FaceDemo() {
  const live = useRef<FaceLive>({ mode: "idle", level: 0 });
  const [mood, setMood] = useState("neutral");
  const [style, setStyle] = useState<"particle" | "dots">("particle");
  const [mic, setMic] = useState(false);
  const [msg, setMsg] = useState("");
  const st = useRef<{ stream?: MediaStream; ctx?: AudioContext; timer?: number; speaking: boolean; thinkUntil: number }>({ speaking: false, thinkUntil: 0 });

  useEffect(() => () => { window.speechSynthesis?.cancel(); stopMic(); }, []);
  function stopMic() { const s = st.current; if (s.timer) window.clearInterval(s.timer); s.stream?.getTracks().forEach((t) => t.stop()); void s.ctx?.close(); s.stream = undefined; s.timer = undefined; setMic(false); }

  async function startMic() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext(); const an = ctx.createAnalyser(); an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(new ArrayBuffer(1024)); const s = st.current; s.stream = stream; s.ctx = ctx;
      s.timer = window.setInterval(() => {
        if (s.speaking) return;
        an.getByteTimeDomainData(buf); let sum = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i]! - 128) / 128; sum += v * v; }
        const lv = Math.sqrt(sum / buf.length);
        if (lv > 0.03) { live.current = { mode: "listening", level: lv }; s.thinkUntil = Date.now() + 900; }
        else if (Date.now() < s.thinkUntil) live.current = { mode: "thinking", level: 0 };
        else live.current = { mode: "idle", level: 0 };
      }, 60);
      setMic(true); setMsg("");
    } catch { setMsg("The microphone is blocked. Allow it in your browser settings."); }
  }

  function speak() {
    if (!window.speechSynthesis) { setMsg("This browser cannot speak out loud."); return; }
    const s = st.current; s.speaking = true; live.current = { mode: "thinking", level: 0 };
    const u = new SpeechSynthesisUtterance("Thanks for coming in. I have read your note, and I want to be honest: I am worried about how this was handled. Can you tell me what you were thinking?");
    let pulse = 0;
    const iv = window.setInterval(() => { pulse = 0.12 + Math.random() * 0.22; }, 90);
    const drive = window.setInterval(() => { const j = () => 0.6 + Math.random() * 0.8; live.current = { mode: "speaking", level: pulse, bands: [pulse * 1.6 * j(), pulse * 1.3 * j(), pulse * 1.0 * j(), pulse * 0.6 * j()] }; pulse *= 0.85; }, 40);
    u.onstart = () => { pulse = 0.2; };
    u.onboundary = () => { pulse = 0.3; };
    const done = () => { window.clearInterval(iv); window.clearInterval(drive); s.speaking = false; live.current = { mode: "idle", level: 0 }; };
    u.onend = done; u.onerror = done;
    window.setTimeout(() => window.speechSynthesis.speak(u), 900);
  }

  return (
    <div>
      <div style={{ background: "#060913", borderRadius: 20, border: "1px solid var(--line)", aspectRatio: "4 / 5", maxHeight: "58vh", margin: "0 auto", overflow: "hidden" }}>
        {style === "particle" ? <ParticleFace live={live} mood={mood} label="Practice partner face, demo" /> : <MatrixFace live={live} mood={mood} label="Practice partner face, demo" />}
      </div>
      <div className="row" style={{ gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: 12 }}>
        <button className="btn" onClick={speak}>Make it speak</button>
        <button className="btn ghost" onClick={mic ? stopMic : startMic}>{mic ? "Stop listening" : "Let it listen"}</button>
        <select value={style} onChange={(e) => setStyle(e.target.value as "particle" | "dots")} aria-label="Style"><option value="particle">Particle bust</option><option value="dots">Dot matrix (old)</option></select>
        <select value={mood} onChange={(e) => setMood(e.target.value)} aria-label="Mood">
          {["supportive", "neutral", "sceptical", "resistant", "anxious"].map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
      {msg ? <p role="alert" style={{ color: "var(--bad)", textAlign: "center" }}>{msg}</p> : null}
      <p className="note" style={{ textAlign: "center" }}>Demo only. Nothing is sent anywhere. In a real practice the voice comes from the AI and the face follows it.</p>
    </div>
  );
}
