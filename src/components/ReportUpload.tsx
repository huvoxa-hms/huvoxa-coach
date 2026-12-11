"use client";
import { useState } from "react";
import { MAX_PDF_BYTES } from "@/lib/pdf/pages";

/** Reads the text of a PDF in the browser (the file itself never leaves the device) and posts the text with a name. */
export default function ReportUpload({ action }: { action: (f: FormData) => void | Promise<void> }) {
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function pick(file: File | undefined) {
    if (!file) return;
    setMsg(null); setText("");
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") { setMsg("Please choose a PDF. Most assessment reports can be saved or downloaded as a PDF."); return; }
    if (file.size > MAX_PDF_BYTES) { setMsg("That PDF is larger than 15 MB."); return; }
    setBusy(true);
    try {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
      let out = "";
      for (let n = 1; n <= Math.min(doc.numPages, 60) && out.length < 40000; n++) {
        const c = await (await doc.getPage(n)).getTextContent();
        out += c.items.map((i) => ("str" in i ? i.str : "")).join(" ") + "\n";
      }
      if (out.trim().length < 50) setMsg("We could not find any text in that PDF. It may be a scan.");
      else { setText(out); if (!title) setTitle(file.name.replace(/\.pdf$/i, "")); }
    } catch { setMsg("We could not read that PDF."); }
    setBusy(false);
  }
  return (
    <form action={action}>
      <input type="hidden" name="text" value={text} />
      <label className="f">Choose a PDF report<input type="file" accept="application/pdf,.pdf" onChange={(e) => pick(e.target.files?.[0])} /></label>
      {busy ? <p className="note" role="status">Reading the report on your device...</p> : null}
      {msg ? <p className="note" role="alert">{msg}</p> : null}
      {text ? <>
        <label className="f">Name this report<input name="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required style={{ width: "100%" }} /></label>
        <label className="f"><input type="checkbox" name="share" /> Release it to my coach now</label>
        <div className="row" style={{ marginTop: 8 }}><button className="btn">Save report</button></div>
      </> : null}
    </form>
  );
}
