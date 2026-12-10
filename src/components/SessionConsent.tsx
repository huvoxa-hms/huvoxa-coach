"use client";
import { useEffect, useRef, useState } from "react";
import { startParticleQr } from "@/lib/qr/particles";

type Status = "waiting" | "scanned" | "consented";
const STEP: Record<Status, { t: string; d: string }> = {
  waiting: { t: "1 · Coachee scans", d: "Show this to your coachee. They point their phone camera at it." },
  scanned: { t: "2 · Coachee is reading", d: "Their phone is showing what is recorded, who sees it, and how to say no." },
  consented: { t: "3 · Consent received", d: "The coachee agreed on their own phone. You can start the session." },
};

/** Live QR consent for one session. Recording stays locked until the coachee's phone confirms. */
export default function SessionConsent({ svg, bits, n, inviteId, link, startSession, startedByCoachee }: { svg: string; bits: string; n: number; inviteId: string; link: string; startSession: () => Promise<void>; startedByCoachee?: boolean }) {
  const [status, setStatus] = useState<Status>(startedByCoachee ? "consented" : "waiting");
  const [copied, setCopied] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!canvas.current) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const run = startParticleQr(canvas.current, { bits, n, phaseOverride: still ? "hold" : undefined });
    return () => run.stop();
  }, [bits, n]);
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
  const c = STEP[status];
  return (
    <div className="consentflow" data-status={status}>
      <div className="qrbox"><canvas ref={canvas} role="img" aria-label="Consent code for the coachee to scan" /><noscript><div dangerouslySetInnerHTML={{ __html: svg }} /></noscript></div>
      <div className="consentside">
        <span className="eyebrow">{c.t}</span>
        <p className="lead" style={{ margin: "0 0 14px" }}>{c.d}</p>
        {status === "consented" ? (
          <form action={startSession}><button className="btn">Start the session</button></form>
        ) : (
          <button className="btn ghost" type="button" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { /* ignore */ } }}>{copied ? "Link copied" : "Send them the link instead"}</button>
        )}
      </div>
    </div>
  );
}
