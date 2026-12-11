import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { CoachingReport, ScaleReading } from "./report-template";

/**
 * Draws a CoachingReport as an A4 PDF. Same six sections as the on-screen report. Standard fonts only (no file
 * assets, so it runs anywhere); characters outside the Latin set are replaced, so Arabic names need the Arabic
 * report work later.
 */
const W = 595, H = 842, M = 48, CW = W - M * 2;
const NAVY = rgb(0.043, 0.122, 0.227), GOLD = rgb(0.72, 0.57, 0.23), INK = rgb(0.1, 0.12, 0.16), GREY = rgb(0.45, 0.48, 0.55), TRACK = rgb(0.88, 0.9, 0.93);
const POL: Record<string, string> = { "+": "strength", "!": "watch-out", "~": "preference" };
const BAND: Record<string, string> = { high: "upper range", mid: "middle", low: "lower range", none: "not entered" };
const clean = (s: string) => s.replace(/[^\x20-\x7E -ÿ–—‘’“”•…]/g, "?");

export async function buildReportPdf(r: CoachingReport): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page!: PDFPage;
  let y = 0;
  let n = 0;
  const footer = (p: PDFPage, i: number) => p.drawText(clean(`${r.assessment.name} · ${r.model.name} · ${r.coachee} · page ${i}`), { x: M, y: 24, size: 8, font: reg, color: GREY });
  const newPage = () => { page = doc.addPage([W, H]); n++; y = H - M; footer(page, n); };
  const need = (h: number) => { if (y - h < 48) newPage(); };
  const wrap = (text: string, font: PDFFont, size: number, width: number) => {
    const out: string[] = [];
    for (const para of clean(text).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const t = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(t, size) > width && line) { out.push(line); line = word; } else line = t;
      }
      out.push(line);
    }
    return out;
  };
  const para = (text: string, o: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; indent?: number; gap?: number } = {}) => {
    const size = o.size ?? 10, font = o.font ?? reg, indent = o.indent ?? 0;
    for (const l of wrap(text, font, size, CW - indent)) { need(size + 4); page.drawText(l, { x: M + indent, y: y - size, size, font, color: o.color ?? INK }); y -= size + 4; }
    y -= o.gap ?? 4;
  };
  const h1 = (t: string) => { need(40); y -= 8; page.drawText(clean(t), { x: M, y: y - 15, size: 15, font: bold, color: NAVY }); y -= 18; page.drawRectangle({ x: M, y: y - 4, width: 36, height: 2, color: GOLD }); y -= 12; };
  const h2 = (t: string) => { need(30); y -= 4; page.drawText(clean(t), { x: M, y: y - 12, size: 12, font: bold, color: NAVY }); y -= 18; };
  const bar = (label: string, pct: number | null, right: string) => {
    need(18);
    page.drawText(clean(label), { x: M, y: y - 9, size: 10, font: reg, color: INK });
    page.drawRectangle({ x: M + 190, y: y - 9, width: 220, height: 7, color: TRACK });
    if (pct !== null) page.drawRectangle({ x: M + 190, y: y - 9, width: Math.max(2, 2.2 * pct), height: 7, color: NAVY });
    page.drawText(clean(right), { x: M + 420, y: y - 9, size: 9, font: reg, color: GREY });
    y -= 17;
  };
  const scaleBlock = (s: ScaleReading) => {
    need(46);
    para(`${s.scale}${s.score !== null ? `  (${s.score})` : ""}`, { font: bold, gap: 0 });
    para(`${BAND[s.band]} · ${s.themeLabel} · high means ${POL[s.polarity]}`, { size: 8.5, color: GREY, gap: 0 });
    para(s.question, { size: 9.5, gap: 6 });
  };

  // Cover band on page one.
  newPage();
  page.drawRectangle({ x: 0, y: H - 170, width: W, height: 170, color: NAVY });
  page.drawText("COACHING REPORT", { x: M, y: H - 60, size: 10, font: bold, color: rgb(0.88, 0.76, 0.48) });
  for (const [i, l] of wrap(r.assessment.name, bold, 24, CW).entries()) page.drawText(l, { x: M, y: H - 92 - i * 28, size: 24, font: bold, color: rgb(1, 1, 1) });
  page.drawText(clean(`${r.model.name} on the four Huvoxa layers  ·  ${r.coachee}  ·  ${r.date}`), { x: M, y: H - 150, size: 10, font: reg, color: rgb(0.85, 0.9, 0.97) });
  y = H - 195;
  para(`${r.assessment.by} · ${r.assessment.category}`, { size: 9, color: GREY });
  para(r.assessment.measures);
  para(r.evidence.note, { size: 9, color: GREY, gap: 8 });

  h1("1. Results at a glance");
  for (const g of r.glance) bar(g.scale, g.pct, `${g.score ?? "-"} · ${BAND[g.band]}`);
  y -= 4;
  for (const s of r.evidence.statements) para(`${s.text} (${s.scale}, ${s.score})`);

  h1("2. Foundation: the four layers");
  para("Always here, whichever model you use.", { size: 9, color: GREY });
  for (const f of r.foundation) {
    h2(f.label);
    para(`${f.purpose} ${f.useOfThisTool}`);
    if (f.emptyNote) para(f.emptyNote, { size: 9, color: GREY });
    for (const p of r.patterns.filter((p) => p.layer === f.layer)) para(`${p.title}. ${p.why} ${p.question}`, { indent: 8 });
    for (const s of f.scales) scaleBlock(s);
    para(`Checkpoints: ${f.checkpoints.join(", ")}`, { size: 8.5, color: GREY, gap: 8 });
  }

  if (r.lens) {
    h1(`3. Through ${r.model.name}`);
    para(r.model.summary, { size: 9, color: GREY });
    for (const st of r.lens) {
      h2(`${st.label} (${st.layer})`);
      para(st.purpose);
      if (!st.scales.length) para("No scale of this assessment lands here. Use the model's own questions.", { size: 9, color: GREY });
      for (const s of st.scales) scaleBlock(s);
      if (st.moreCount) para(`And ${st.moreCount} more in the results at a glance.`, { size: 9, color: GREY });
      para(`Ask: ${st.prompts.join("  |  ")}`, { size: 9, color: GREY, gap: 8 });
    }
  }

  if (r.gaps.length) {
    h1("Pairs to compare");
    for (const g of r.gaps) para(`${g.a} ${g.difference > 0 ? "is above" : g.difference < 0 ? "is below" : "matches"} ${g.b}${g.difference ? ` by ${Math.abs(g.difference)} points` : ""}. ${g.note}`);
  }

  h1("4. Where to start");
  if (!r.focus.length) para("Nothing stands out yet. Start with the highest and lowest scores the coachee recognises.", { size: 9, color: GREY });
  r.focus.forEach((f, i) => { para(`${i + 1}. ${f.title}`, { font: bold, gap: 0 }); para(f.why, { indent: 12, gap: 0, size: 9.5 }); para(f.question, { indent: 12, size: 9.5, gap: 6 }); });

  h1("5. Plan");
  para(r.plan.title, { size: 9, color: GREY });
  para(r.plan.prompts.join(" "));
  for (const f of r.plan.fields) {
    need(34); para(f, { size: 9.5, gap: 0 });
    page.drawLine({ start: { x: M, y: y - 14 }, end: { x: M + CW, y: y - 14 }, thickness: 0.5, color: TRACK }); y -= 22;
  }

  h1("6. Coach notes");
  for (const nt of r.coachNotes) para(`• ${nt}`, { size: 9.5 });

  return doc.save();
}
