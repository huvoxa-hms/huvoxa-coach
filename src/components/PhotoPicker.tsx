"use client";
import { useRef, useState } from "react";

/** Pick or take a photo, shrink it in the browser to a small square, and send it. */
export default function PhotoPicker({ save, remove, hasPhoto }: { save: (dataUrl: string) => Promise<{ error?: string }>; remove: () => Promise<void>; hasPhoto: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function onFile(f: File | undefined) {
    if (!f) return;
    setBusy(true); setErr("");
    try {
      const bmp = await createImageBitmap(f);
      const side = Math.min(bmp.width, bmp.height), S = 256;
      const cv = document.createElement("canvas"); cv.width = S; cv.height = S;
      cv.getContext("2d")!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, S, S);
      const r = await save(cv.toDataURL("image/jpeg", 0.82));
      if (r.error) setErr(r.error); else location.reload();
    } catch { setErr("That picture could not be read. Try another."); }
    setBusy(false);
  }
  return (
    <div className="row" style={{ gap: 8 }}>
      <input ref={input} type="file" accept="image/*" capture="user" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <button type="button" className="btn ghost" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Saving…" : hasPhoto ? "Change photo" : "Add your photo"}</button>
      {hasPhoto ? <button type="button" className="btn ghost" onClick={async () => { await remove(); location.reload(); }}>Remove</button> : null}
      {err ? <span className="note" role="alert" style={{ color: "var(--bad)" }}>{err}</span> : null}
    </div>
  );
}
