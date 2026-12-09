"use client";
import { useEffect, useRef, useState } from "react";
import { startParticleQr } from "@/lib/qr/particles";

type Status = "waiting" | "scanned" | "consented";
const COPY: Record<Status, { title: string; sub: string }> = {
  waiting: { title: "Scan to pair", sub: "Ask your coachee to point their phone camera at this code." },
  scanned: { title: "Scanned", sub: "Your coachee is reading the consent. Nothing is recorded yet." },
  consented: { title: "Consent given", sub: "Your coachee has agreed. You can start the session." },
};

/** Full-screen pairing for the coach's phone or laptop: glowing QR, live status. Polls until the coachee consents. */
export default function PairScreen({ svg, bits, n, inviteId, link, back }: { svg: string; bits: string; n: number; inviteId: string; link: string; back: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<Status>("waiting");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (status === "consented") return;
    const t = setInterval(async () => {
      try {
        const r = await fetch(`/api/pair/status?invite=${encodeURIComponent(inviteId)}`, { cache: "no-store" });
        if (r.ok) setStatus(((await r.json()) as { status: Status }).status);
      } catch { /* try again on the next tick */ }
    }, 2000);
    return () => clearInterval(t);
  }, [inviteId, status]);
  useEffect(() => {
    if (!canvas.current) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const run = startParticleQr(canvas.current, { bits, n, phaseOverride: still ? "hold" : undefined });
    return () => run.stop();
  }, [bits, n]);
  const c = COPY[status];
  return (
    <div className="pair" data-status={status}>
      <style>{`
.pair{min-height:100dvh;display:grid;place-items:center;padding:24px;position:relative;overflow:hidden;background:#070b14;color:#f1f4f9;font-family:var(--body,system-ui)}
.pair::before,.pair::after{content:"";position:absolute;border-radius:50%;filter:blur(90px);opacity:.5}
.pair::before{width:520px;height:520px;background:#5ad1c4;left:-140px;top:-140px;animation:pa 14s ease-in-out infinite alternate}
.pair::after{width:560px;height:560px;background:#4b7bff;right:-180px;bottom:-160px;opacity:.4;animation:pa 18s ease-in-out infinite alternate-reverse}
@keyframes pa{to{transform:translate(90px,60px)}}
.pair-in{position:relative;z-index:1;text-align:center;display:grid;gap:22px;justify-items:center;max-width:460px}
.pair h1{margin:0;font-size:clamp(28px,6vw,40px);letter-spacing:-.01em}
.pair p{margin:0;color:#a3afc4}
.qrw{position:relative;width:min(78vw,340px);aspect-ratio:1}
.qrw canvas{position:relative;z-index:2;width:100%;height:100%;border-radius:32px;box-shadow:0 30px 80px rgba(0,0,0,.5);display:block}
.ring{position:absolute;inset:-14px;border-radius:44px;border:2px solid rgba(90,209,196,.6);z-index:1;animation:ring 2.8s ease-out infinite}
.ring.r2{animation-delay:1.4s}
@keyframes ring{from{transform:scale(.97);opacity:.9}to{transform:scale(1.18);opacity:0}}
.pair[data-status="scanned"] .ring{border-color:rgba(240,194,122,.7)}
.pair[data-status="consented"] .ring{display:none}
.pair[data-status="consented"] .qrw canvas{filter:blur(10px) brightness(.5);transition:.5s}
.ok{position:absolute;inset:0;z-index:3;display:none;place-items:center}
.pair[data-status="consented"] .ok{display:grid}
.ok span{width:110px;height:110px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,#5ad1c4,#7ee6da);box-shadow:0 0 60px rgba(90,209,196,.7);animation:pop .5s cubic-bezier(.2,1.4,.4,1)}
@keyframes pop{from{transform:scale(.2);opacity:0}}
.ok svg{width:56px;height:56px;stroke:#04110f;stroke-width:3.2;fill:none}
.pill{display:inline-flex;gap:8px;align-items:center;padding:8px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.07);backdrop-filter:blur(14px);font-size:14px}
.pill i{width:8px;height:8px;border-radius:50%;background:#a3afc4;animation:blink 1.4s infinite}
.pair[data-status="scanned"] .pill i{background:#f0c27a}
.pair[data-status="consented"] .pill i{background:#5ad1c4;animation:none}
@keyframes blink{50%{opacity:.25}}
.pbtn{display:inline-block;padding:13px 22px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#f1f4f9;text-decoration:none;font-weight:600;font-size:15px;cursor:pointer}
.pbtn.p{background:linear-gradient(135deg,#5ad1c4,#7ee6da);color:#04110f;border-color:transparent}
.small{font-size:13px}
@media (prefers-reduced-motion:reduce){.pair *,.pair::before,.pair::after{animation:none!important}}
      `}</style>
      <div className="pair-in">
        <div className="pill" role="status" aria-live="polite"><i />{status === "waiting" ? "Waiting for scan" : status === "scanned" ? "Scanned" : "Paired"}</div>
        <h1>{c.title}</h1>
        <div className="qrw">
          <div className="ring" /><div className="ring r2" />
          <canvas ref={canvas} role="img" aria-label="Pairing code. Scan it with your phone camera." />
          <noscript><div dangerouslySetInnerHTML={{ __html: svg }} /></noscript>
          <div className="ok" aria-hidden="true"><span><svg viewBox="0 0 24 24"><path d="M5 12l4.5 4.5L19 7" /></svg></span></div>
        </div>
        <p>{c.sub}{status === "waiting" ? " Hold steady while the dots form the code." : ""}</p>
        {status === "consented" ? <a className="pbtn p" href={back}>Back to coachee</a> : (
          <div className="small" style={{ display: "grid", gap: 10, justifyItems: "center" }}>
            <button className="pbtn" type="button" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { /* ignore */ } }}>{copied ? "Link copied" : "Copy link instead"}</button>
            <a href={back} style={{ color: "#a3afc4" }}>Cancel</a>
          </div>
        )}
      </div>
    </div>
  );
}
