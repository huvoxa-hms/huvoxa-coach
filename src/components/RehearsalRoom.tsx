"use client";
import { useEffect, useRef, useState } from "react";
import { type FaceLive } from "./MatrixFace";
import DotFace from "./DotFace";
import { bandsOf, levelOf } from "./face-audio";
import { renderPdf, type PdfPage } from "@/lib/pdf/pages";

/**
 * The live practice screen. The phone talks straight to OpenAI over WebRTC using a short-lived key from our server.
 * Audio never passes through our server and nothing is recorded. The face is driven by the loudness of the two voices.
 */
/** What OpenAI reports per response (token counts, split by audio and text). Added up over the whole practice and saved so we know the real cost. */
export type Usage = Record<string, number>;
type RtUsage = { input_tokens?: number; output_tokens?: number; input_token_details?: { text_tokens?: number; audio_tokens?: number; cached_tokens?: number }; output_token_details?: { text_tokens?: number; audio_tokens?: number } };
function addUsage(into: Usage, u?: RtUsage) {
  if (!u) return;
  const add = (k: string, n?: number) => { if (typeof n === "number" && n > 0) into[k] = (into[k] ?? 0) + n; };
  add("responses", 1); add("in", u.input_tokens); add("out", u.output_tokens);
  add("inText", u.input_token_details?.text_tokens); add("inAudio", u.input_token_details?.audio_tokens); add("inCached", u.input_token_details?.cached_tokens);
  add("outText", u.output_token_details?.text_tokens); add("outAudio", u.output_token_details?.audio_tokens);
}
type Phase = "ready" | "connecting" | "live" | "wrapping" | "review" | "done" | "error";

const SUMMARY_ASK =
  "Step out of the role now. Base this ONLY on what the practitioner actually said in this conversation. Do not invent anything. Write exactly three short lines, about 'the practitioner' (never use any names), each tied to something they really said, starting with these labels: 'Keep:' one thing that worked and is worth keeping; 'Rework:' one thing to change; 'Next:' the hardest moment to try again. If they said little or nothing, write only: 'There was not enough said in this practice to give feedback.' Plain text only.";

export default function RehearsalRoom({ token, id, persona, mood, finish }: {
  token: string; id: string; persona: string; mood: string;
  finish: (seconds: number, summary: string, share: boolean, transcript: { who: "me" | "partner"; text: string }[], usage?: Usage) => Promise<{ error?: string }>;
}) {
  const live = useRef<FaceLive>({ mode: "idle", level: 0 });
  const [phase, setPhase] = useState<Phase>("ready");
  const [err, setErr] = useState("");
  const [left, setLeft] = useState(0);
  const [modeLabel, setModeLabel] = useState<"idle" | "speaking" | "thinking" | "listening">("idle");
  const [typed, setTyped] = useState("");
  const [summary, setSummary] = useState("");
  const [share, setShare] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rev, setRev] = useState(0);
  const [points, setPoints] = useState<{ kind: string; text: string }[]>([]);
  const bump = () => setRev((n) => n + 1);
  const [doc, setDoc] = useState<{ pages: PdfPage[]; total: number; name: string } | null>(null);
  const [focus, setFocus] = useState<{ page: number; pos: number; k: number; note?: string } | null>(null);
  const [docBusy, setDocBusy] = useState("");
  const pageEls = useRef<Record<number, HTMLDivElement | null>>({});
  const docBox = useRef<HTMLDivElement | null>(null);
  const docRef = useRef<{ pages: PdfPage[]; total: number; name: string } | null>(null);

  /** Gives the AI the pages as images. Done once the call is open. */
  function sendDoc(d: { pages: PdfPage[]; total: number; name: string }, ask: boolean) {
    const dc = r.current.dc; if (!dc || dc.readyState !== "open") return;
    for (const p of d.pages) dc.send(JSON.stringify({ type: "conversation.item.create", item: { type: "message", role: "user", content: [
      { type: "input_text", text: `The person shared a PDF. This is page ${p.n} of ${d.total}${d.total > d.pages.length ? ` (only the first ${d.pages.length} pages were shared)` : ""}.` },
      { type: "input_image", image_url: p.ai },
    ] } }));
    if (ask) dc.send(JSON.stringify({ type: "response.create", response: { instructions: "The person has just shared a PDF and you can see its pages. Briefly say you can see it, mention what it seems to be about in one sentence, and ask what they would like you to focus on. Keep it short." } }));
  }

  async function pickPdf(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    setErr(""); setDocBusy("Reading your PDF…");
    try {
      const out = await renderPdf(f);
      const d = { ...out, name: f.name };
      docRef.current = d; setDoc(d); setFocus(null);
      if (r.current.dc?.readyState === "open") sendDoc(d, true);
    } catch (x) { setErr(x instanceof Error ? x.message : "Could not read that PDF"); }
    setDocBusy("");
  }

  useEffect(() => {
    if (!focus) return;
    const el = pageEls.current[focus.page], box = docBox.current;
    if (!el || !box) return;
    box.scrollTo({ top: Math.max(0, el.offsetTop + el.clientHeight * (focus.pos / 100) - box.clientHeight * 0.35), behavior: "smooth" });
  }, [focus]);
  const r = useRef<{ usage: Usage; pc?: RTCPeerConnection; dc?: RTCDataChannel; mic?: MediaStream; ctx?: AudioContext; started: number; max: number; waiting: boolean; userTalking: boolean; micAn?: AnalyserNode; outAn?: AnalyserNode; tick?: number; summaryResolve?: (t: string) => void; ended: boolean; turns: { key: string; who: "me" | "partner"; text: string }[] }>({ started: 0, max: 0, waiting: false, userTalking: false, ended: false, turns: [], usage: {} });

  function cleanup() {
    const s = r.current;
    if (s.tick) window.clearInterval(s.tick);
    s.dc?.close(); s.pc?.close(); s.mic?.getTracks().forEach((t) => t.stop()); void s.ctx?.close();
    live.current = { mode: "idle", level: 0 };
  }
  useEffect(() => () => cleanup(), []);

  async function start() {
    setErr(""); setPhase("connecting");
    const s = r.current;
    try {
      s.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).catch(() => { throw new Error("The microphone is blocked. Allow it in your browser settings and try again."); });
      const res = await fetch(`/api/me/${token}/rehearsal/${id}/start`, { method: "POST" });
      const j = (await res.json()) as { secret?: string; model?: string; maxSeconds?: number; error?: string };
      if (!res.ok || !j.secret) throw new Error(j.error ?? "Could not start");
      s.max = j.maxSeconds ?? 600;

      const ctx = new AudioContext(); s.ctx = ctx;
      const micAn = ctx.createAnalyser(); micAn.fftSize = 1024; ctx.createMediaStreamSource(s.mic).connect(micAn); s.micAn = micAn;
      const pc = new RTCPeerConnection(); s.pc = pc;
      const audio = new Audio(); audio.autoplay = true;
      pc.ontrack = (e) => {
        audio.srcObject = e.streams[0]!;
        const outAn = ctx.createAnalyser(); outAn.fftSize = 1024; ctx.createMediaStreamSource(e.streams[0]!).connect(outAn); s.outAn = outAn;
      };
      s.mic.getTracks().forEach((t) => pc.addTrack(t, s.mic!));
      const dc = pc.createDataChannel("oai-events"); s.dc = dc;
      dc.onmessage = (m) => onEvent(m.data as string);
      dc.onopen = () => { s.started = Date.now(); setPhase("live"); begin(); if (docRef.current) sendDoc(docRef.current, false); dc.send(JSON.stringify({ type: "response.create" })); };
      const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
      const ans = await fetch("https://api.openai.com/v1/realtime/calls", { method: "POST", body: offer.sdp, headers: { Authorization: `Bearer ${j.secret}`, "Content-Type": "application/sdp" } });
      if (!ans.ok) throw new Error("The voice service could not connect. Try again in a moment.");
      await pc.setRemoteDescription({ type: "answer", sdp: await ans.text() });
    } catch (e) {
      cleanup(); setErr(e instanceof Error ? e.message : "Could not start"); setPhase("error");
    }
  }

  /** Text fallback: the same turn as speaking, for a noisy room or a failing microphone. */
  function sendTyped() {
    const s = r.current, text = typed.trim();
    if (!text || !s.dc || s.dc.readyState !== "open") return;
    s.dc.send(JSON.stringify({ type: "conversation.item.create", item: { type: "message", role: "user", content: [{ type: "input_text", text }] } }));
    s.turns.push({ key: "t:" + Date.now(), who: "me", text }); bump();
    setTyped("");
    answer();
  }

  function begin() {
    const s = r.current;
    const mb = new Uint8Array(new ArrayBuffer(1024)), ob = new Uint8Array(new ArrayBuffer(1024)), fb = new Uint8Array(new ArrayBuffer(512));
    s.tick = window.setInterval(() => {
      const mic = s.micAn ? levelOf(s.micAn, mb) : 0, out = s.outAn ? levelOf(s.outAn, ob) : 0;
      if (out > 0.015) live.current = { mode: "speaking", level: out, bands: s.outAn ? bandsOf(s.outAn, fb) : undefined };
      else if (s.waiting) live.current = { mode: "thinking", level: 0 };
      else if (s.userTalking && mic > 0.02) live.current = { mode: "listening", level: mic };
      else live.current = { mode: "idle", level: 0 };
      setModeLabel((m) => (m === live.current.mode ? m : (live.current.mode as typeof m)));
      const elapsed = Math.round((Date.now() - s.started) / 1000);
      setLeft(Math.max(0, s.max - elapsed));
      if (elapsed >= s.max && !s.ended) void stop();
    }, 60);
  }

  // Answer scheduling: one response at a time. If she is still busy, the answer is queued and sent when she finishes.
  const busy = useRef(false);
  const queued = useRef(false);
  const watchdog = useRef<number | undefined>(undefined);
  function answer() {
    const s = r.current;
    if (s.ended || s.dc?.readyState !== "open") return;
    if (busy.current) { queued.current = true; return; }
    s.dc.send(JSON.stringify({ type: "response.create" }));
    // Safety net: if nothing started within 3.5 s, ask again once so a question never meets silence.
    window.clearTimeout(watchdog.current);
    watchdog.current = window.setTimeout(() => { if (!busy.current && !r.current.ended && !r.current.userTalking && r.current.dc?.readyState === "open") r.current.dc.send(JSON.stringify({ type: "response.create" })); }, 3500);
  }

  function onEvent(raw: string) {
    const s = r.current;
    let e: { item?: { type?: string; name?: string; call_id?: string; arguments?: string }; type?: string; text?: string; item_id?: string; transcript?: string; response_id?: string; response?: { output?: { content?: { text?: string; transcript?: string }[] }[]; usage?: RtUsage } };
    try { e = JSON.parse(raw); } catch { return; }
    switch (e.type) {
      // Transcript: placeholders keep the order; the text arrives later and fills them in.
      case "input_audio_buffer.committed": if (e.item_id) s.turns.push({ key: "i:" + e.item_id, who: "me", text: "" }); break;
      case "conversation.item.input_audio_transcription.completed": {
        const t = s.turns.find((x) => x.key === "i:" + e.item_id); if (t && e.transcript) t.text = e.transcript; bump();
        // We decide when she answers: only when real words were heard. Noise and stray sounds get no reply.
        const words = (e.transcript ?? "").match(/[\p{L}\p{N}]+/gu) ?? [];
        if ((words.length >= 2 || (words.length === 1 && words[0].length >= 3)) && !s.ended) answer();
        break;
      }
      case "response.output_item.done": {
        const it = e.item;
        if (it?.type === "function_call" && it.name === "show_part") {
          try {
            const a = JSON.parse(it.arguments ?? "{}") as { page?: number; position?: number; note?: string };
            const page = Math.round(a.page ?? 1), pos = Math.min(100, Math.max(0, Math.round(a.position ?? 0)));
            if (page >= 1) setFocus((f) => ({ page, pos, k: (f?.k ?? 0) + 1, note: typeof a.note === "string" ? a.note.trim().slice(0, 60) : undefined }));
          } catch { /* ignore */ }
          if (it.call_id && s.dc?.readyState === "open") s.dc.send(JSON.stringify({ type: "conversation.item.create", item: { type: "function_call_output", call_id: it.call_id, output: "{\"ok\":true}" } }));
          // A tool call alone never ends her turn: she carries on and speaks.
          answer();
        }
        if (it?.type === "function_call" && it.name === "add_key_point") {
          try {
            const a = JSON.parse(it.arguments ?? "{}") as { kind?: string; text?: string };
            const text = (a.text ?? "").trim().slice(0, 200);
            if (text) setPoints((p) => [...p, { kind: a.kind === "action" ? "action" : "learning", text }]);
          } catch { /* ignore a malformed point */ }
          if (it.call_id && s.dc?.readyState === "open") s.dc.send(JSON.stringify({ type: "conversation.item.create", item: { type: "function_call_output", call_id: it.call_id, output: "{\"ok\":true}" } }));
          // A tool call alone never ends her turn: she carries on and speaks.
          answer();
        }
        break;
      }
      case "response.output_audio_transcript.done": case "response.audio_transcript.done": { const t = s.turns.find((x) => x.key === "r:" + e.response_id); if (t && e.transcript) t.text = e.transcript; bump(); break; }
      case "input_audio_buffer.speech_started": s.userTalking = true; s.waiting = false; break;
      case "input_audio_buffer.speech_stopped": s.userTalking = false; s.waiting = !s.ended; break;
      case "response.created": { busy.current = true; window.clearTimeout(watchdog.current); s.waiting = !s.ended; const rid = (e as { response?: { id?: string } }).response?.id; if (rid && !s.ended) s.turns.push({ key: "r:" + rid, who: "partner", text: "" }); bump(); break; }
      case "output_audio_buffer.started": s.waiting = false; break;
      case "response.output_text.done": case "response.text.done": if (s.summaryResolve && e.text) { s.summaryResolve(e.text); s.summaryResolve = undefined; } break;
      case "response.done": {
        busy.current = false;
        if (queued.current) { queued.current = false; window.setTimeout(answer, 150); }
        s.waiting = false;
        addUsage(s.usage, e.response?.usage);
        if (s.summaryResolve) {
          const t = (e.response?.output ?? []).flatMap((o) => o.content ?? []).map((c) => c.text ?? "").join(" ").trim();
          if (t) { s.summaryResolve(t); s.summaryResolve = undefined; }
        }
        break;
      }
    }
  }

  async function stop() {
    const s = r.current;
    if (s.ended) return;
    s.ended = true; setPhase("wrapping");
    live.current = { mode: "thinking", level: 0 };
    const seconds = Math.round((Date.now() - s.started) / 1000);
    s.mic?.getTracks().forEach((t) => (t.enabled = false));
    let text = "";
    const spoke = s.turns.filter((x) => x.who === "me" && x.text.trim()).length;
    if (seconds >= 30 && spoke >= 2 && s.dc?.readyState === "open") {
      text = await new Promise<string>((resolve) => {
        s.summaryResolve = resolve;
        window.setTimeout(() => resolve(""), 12000);
        s.dc!.send(JSON.stringify({ type: "response.create", response: { output_modalities: ["text"], instructions: SUMMARY_ASK } }));
      });
    }
    cleanup();
    s.started = s.started || Date.now();
    // Whatever the AI did or did not record live, the closing summary always fills the key points.
    const fromSummary = text.split("\n").map((l) => l.trim().replace(/^[-*•\d.)\s]+/, "").match(/^(keep|rework|next)\s*:\s*(.+)$/i)).filter((m): m is RegExpMatchArray => !!m).map((m) => ({ kind: m[1]!.toLowerCase() === "next" ? "action" : "learning", text: (m[1]!.toLowerCase() === "rework" ? "Rework: " : m[1]!.toLowerCase() === "keep" ? "Keep: " : "") + m[2]!.trim().slice(0, 200) }));
    if (fromSummary.length) setPoints((p) => { const seen = new Set(p.map((x) => x.text.toLowerCase())); return [...p, ...fromSummary.filter((x) => !seen.has(x.text.toLowerCase()))]; });
    setSummary(text.trim()); setLeft(seconds); setPhase("review");
  }

  async function save() {
    setSaving(true);
    const res = await finish(left, summary, share, r.current.turns.filter((t) => t.text.trim()).map(({ who, text }) => ({ who, text })), r.current.usage);
    setSaving(false);
    if (res.error) { setErr(res.error); return; }
    setPhase("done");
  }

  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  void rev;
  const lines = r.current.turns.filter((x) => x.text.trim());
  const MOOD: Record<string, string> = { supportive: "Supportive", neutral: "Neutral", sceptical: "Sceptical", resistant: "Resistant", anxious: "Anxious" };
  const showRoom = phase === "ready" || phase === "connecting" || phase === "live" || phase === "wrapping";
  return (
    <div className="rm">
      <div className="rm-bar">
        <div><span className="rm-eyebrow">Practice partner · AI</span><b>{persona}</b></div>
        <div className="rm-bar-r"><span className="rm-chip">{MOOD[mood] ?? mood}</span>{phase === "live" ? <span className={`rm-time${left <= 60 ? " warn" : ""}`} aria-live="off">{mm}</span> : null}</div>
      </div>
      {showRoom ? (
      <div className="rm-grid">
        {doc ? (
        <aside className="rm-side rm-left rm-doc" aria-label="Shared PDF">
          <h3>{doc.name}</h3>
          <div className="rm-docbox" ref={docBox}>
            {doc.pages.map((p) => (
              <div key={p.n} className="rm-page" ref={(el) => { pageEls.current[p.n] = el; }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={`Page ${p.n}`} width={p.w} height={p.h} />
                {focus?.page === p.n ? <i key={focus.k} className="rm-spot" style={{ top: `${focus.pos}%` }}>{focus.note ? <b className="rm-note">{focus.note}</b> : null}</i> : null}
              </div>
            ))}
          </div>
        </aside>
        ) : (
        <aside className="rm-side rm-left" aria-label="Conversation">
          <h3>Conversation</h3>
          <div className="rm-scroll" ref={(el) => { if (el) el.scrollTop = el.scrollHeight; }}>
            {lines.length ? lines.map((l, k) => <p key={k} className={l.who === "me" ? "me" : "her"}><span>{l.who === "me" ? "You" : persona}</span>{l.text}</p>) : <p className="rm-empty">What you and {persona} say appears here.</p>}
          </div>
        </aside>
        )}
        <div className="rm-stage">
          <div className="rm-face">
            <DotFace live={live} mood={mood} label={`${persona}, a practice partner`} />
          </div>
          {phase === "ready" || phase === "live" ? (
            <label className="btn ghost rm-add">{docBusy || (doc ? "Replace PDF" : "Add a PDF to talk through")}<input type="file" accept="application/pdf,.pdf" onChange={pickPdf} hidden /></label>
          ) : null}
          <p className="rm-cap" aria-live="polite">{phase === "live" ? ({ idle: "Your turn. Speak when you are ready", listening: "Listening to you…", thinking: `${persona} is thinking…`, speaking: `${persona} is speaking` } as const)[modeLabel] : phase === "connecting" ? "Connecting…" : phase === "wrapping" ? "Finishing up…" : "Ready when you are"}</p>
          {phase === "ready" ? <div className="rm-ctl" style={{ flexDirection: "column", alignItems: "center" }}><button className="btn" onClick={start}>Start the practice</button><p className="note">Use headphones if you can. Allow the microphone when asked. {persona} greets you first.</p></div> : null}
          {phase === "live" ? <div className="rm-ctl" style={{ flexDirection: "column", alignItems: "center" }}><form className="rm-type" onSubmit={(e) => { e.preventDefault(); sendTyped(); }}><input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={`Or type to ${persona} if the microphone is not working`} maxLength={500} aria-label="Type a message" /><button className="btn ghost" disabled={!typed.trim()}>Send</button></form><button className="btn ghost" onClick={() => void stop()}>Finish the practice</button>{left <= 60 ? <p className="note">About a minute left.</p> : null}</div> : null}
        </div>
        <aside className="rm-side rm-right" aria-label="Key points">
          <h3>Key points</h3>
          <div className="rm-scroll">
            {points.length ? points.map((p, k) => <div key={k} className={`rm-point ${p.kind}`}><span>{p.kind === "action" ? "Do next" : "Learning"}</span>{p.text}</div>) : <p className="rm-empty">Key learnings and actions from {persona}&apos;s advice appear here as you talk.</p>}
          </div>
        </aside>
      </div>
      ) : null}
      
      {phase === "review" ? (
        <div className="panel" style={{ marginTop: 14 }}>
          <h2>How did it go?</h2>
          <p className="note">The conversation was saved as text (no audio) for you and your coach. Below is a short summary the practice partner wrote about you, with no names. Edit it or clear it. Your coach sees it only if you tick the box.</p>
          {points.length ? <div style={{ margin: "0 0 12px" }}><b>Key points from this practice</b><ul className="clean">{points.map((p, k) => <li key={k}>{p.kind === "action" ? "Do next: " : ""}{p.text}</li>)}</ul></div> : null}
          <textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={6} maxLength={1200} placeholder="A few lines about what you practised (optional)" style={{ width: "100%" }} />
          <label className="row" style={{ gap: 8, margin: "10px 0" }}><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /> Also share this summary with my coach</label>
          {err ? <p role="alert" style={{ color: "var(--bad)" }}>{err}</p> : null}
          <button className="btn" onClick={save} disabled={saving}>{saving ? "Saving…" : "Done"}</button>
        </div>
      ) : null}
      {phase === "done" ? <div className="panel" style={{ marginTop: 14 }}><h2>Well done</h2><p>Practice saved. The text of the conversation is saved in your practice history, where you can read or delete it.</p><a className="btn" href={`/me/${token}`}>Back to my coaching</a></div> : null}
      {phase === "error" ? <div className="panel" style={{ marginTop: 14 }}><p role="alert" style={{ color: "var(--bad)", margin: 0 }}>{err}</p><p className="note">If the practice already started, ask your coach to set up a new one.</p><a className="btn ghost" href={`/me/${token}`}>Back</a></div> : null}
    </div>
  );
}
