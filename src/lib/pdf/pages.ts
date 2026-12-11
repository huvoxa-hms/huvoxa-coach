/**
 * Turns a PDF the coachee picks into page images, in the browser. The file never goes to our server.
 * The images are shown on screen and sent to the live voice partner so it can look at them.
 */
export type PdfPage = { n: number; url: string; /** Smaller copy sent to the AI (kept under what a live data channel carries in one message). */ ai: string; w: number; h: number };
export const MAX_PDF_BYTES = 15 * 1024 * 1024;
export const MAX_PDF_PAGES = 12;

export async function renderPdf(file: File): Promise<{ pages: PdfPage[]; total: number }> {
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) throw new Error("Please choose a PDF. In PowerPoint or Word, use Save as PDF first.");
  if (file.size > MAX_PDF_BYTES) throw new Error("That PDF is larger than 15 MB. Try a smaller one.");
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  const total = doc.numPages;
  const pages: PdfPage[] = [];
  for (let n = 1; n <= Math.min(total, MAX_PDF_PAGES); n++) {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(2, 1100 / base.width);
    const vp = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser could not read the PDF");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    // A smaller copy for the AI: shrink until one message is safely under the channel limit.
    let ai = "", q = 0.6, w = Math.min(canvas.width, 900);
    for (let k = 0; k < 6; k++) {
      const c2 = document.createElement("canvas"); c2.width = w; c2.height = Math.round(canvas.height * (w / canvas.width));
      c2.getContext("2d")!.drawImage(canvas, 0, 0, c2.width, c2.height);
      ai = c2.toDataURL("image/jpeg", q);
      if (ai.length < 170_000) break;
      q = Math.max(0.35, q - 0.1); w = Math.round(w * 0.85);
    }
    pages.push({ n, url: canvas.toDataURL("image/jpeg", 0.72), ai, w: canvas.width, h: canvas.height });
  }
  return { pages, total };
}
