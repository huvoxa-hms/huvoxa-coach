"use client";
import { useRef, useState } from "react";

/** Pick a logo, shrink it in the browser to fit 320 by 120 pixels, keep transparency, and send it. */
export default function LogoPicker({ save, remove, logo }: { save: (dataUrl: string) => Promise<{ error?: string }>; remove: () => Promise<void>; logo: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function onFile(f: File | undefined) {
    if (!f) return;
    setBusy(true); setErr("");
    try {
      if (f.type === "image/svg+xml") throw new Error("svg");
      const bmp = await createImageBitmap(f);
      const k = Math.min(1, 320 / bmp.width, 120 / bmp.height);
      const cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(bmp.width * k)); cv.height = Math.max(1, Math.round(bmp.height * k));
      cv.getContext("2d")!.drawImage(bmp, 0, 0, cv.width, cv.height);
      const r = await save(cv.toDataURL("image/png"));
      if (r.error) setErr(r.error); else location.reload();
    } catch { setErr("That logo could not be read. Use a PNG or JPEG picture."); }
    setBusy(false);
  }
  return (
    <div style={{ margin: "8px 0" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {logo ? <img src={logo} alt="Your logo" style={{ maxWidth: 240, maxHeight: 90, display: "block", marginBottom: 8, background: "rgba(128,128,128,.12)", borderRadius: 8, padding: 6 }} /> : null}
      <div className="row" style={{ gap: 8 }}>
        <input ref={input} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        <button type="button" className="btn ghost" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Saving…" : logo ? "Change logo" : "Upload a logo"}</button>
        {logo ? <button type="button" className="btn ghost" onClick={async () => { await remove(); location.reload(); }}>Remove</button> : null}
        {err ? <span className="note" role="alert" style={{ color: "var(--bad)" }}>{err}</span> : null}
      </div>
      <p className="note" style={{ margin: "4px 0 0" }}>PNG or JPEG. It is resized in your browser and shown to your coachees only.</p>
    </div>
  );
}
