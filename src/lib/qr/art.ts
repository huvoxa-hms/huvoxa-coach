import QRCode from "qrcode";

/**
 * A branded QR code as one SVG: round gradient dots, rounded finder squares and a centre mark. Dark dots on a light
 * card on purpose: every phone camera reads that, while light-on-dark codes fail on some devices.
 * Error correction is level H so the centre mark and the rounded dots cost nothing in scan reliability.
 */
export function qrArtSvg(text: string, opts: { id?: string } = {}): string {
  const uid = opts.id ?? "q";
  const qr = QRCode.create(text, { errorCorrectionLevel: "H" });
  const n = qr.modules.size;
  const data = qr.modules.data;
  const C = 10; // cell size
  const M = 4; // quiet zone in modules
  const size = (n + M * 2) * C;
  const inFinder = (x: number, y: number) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  const mid = n / 2;
  const hole = 4.5; // half-width of the centre clearing, in modules
  const inHole = (x: number, y: number) => Math.abs(x + 0.5 - mid) < hole && Math.abs(y + 0.5 - mid) < hole;

  let dots = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!data[y * n + x] || inFinder(x, y) || inHole(x, y)) continue;
    dots += `<circle cx="${(x + M) * C + C / 2}" cy="${(y + M) * C + C / 2}" r="${C * 0.44}"/>`;
  }
  const finder = (fx: number, fy: number) => {
    const x = (fx + M) * C, y = (fy + M) * C;
    return `<rect x="${x + C / 2}" y="${y + C / 2}" width="${6 * C}" height="${6 * C}" rx="${C * 2}" fill="none" stroke="url(#${uid}g)" stroke-width="${C}"/>` +
      `<rect x="${x + 2 * C}" y="${y + 2 * C}" width="${3 * C}" height="${3 * C}" rx="${C * 1.1}"/>`;
  };
  const cx = size / 2;
  const r = hole * C * 0.9;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="QR code to scan with your phone camera">
<defs><linearGradient id="${uid}g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${size}" y2="${size}"><stop offset="0" stop-color="#08142b"/><stop offset="1" stop-color="#0b6a72"/></linearGradient></defs>
<rect width="${size}" height="${size}" rx="${C * 3}" fill="#ffffff"/>
<g fill="url(#${uid}g)">${dots}${finder(0, 0)}${finder(n - 7, 0)}${finder(0, n - 7)}</g>
<circle cx="${cx}" cy="${cx}" r="${r}" fill="#ffffff"/>
<circle cx="${cx}" cy="${cx}" r="${r * 0.82}" fill="url(#${uid}g)"/>
<text x="${cx}" y="${cx + r * 0.3}" text-anchor="middle" font-family="Sora, system-ui, sans-serif" font-weight="700" font-size="${r * 0.95}" fill="#ffffff">H</text>
</svg>`;
}

/** Module matrix for the moving-dots version. */
export function qrMatrix(text: string): { n: number; bits: string } {
  const qr = QRCode.create(text, { errorCorrectionLevel: "H" });
  let bits = "";
  for (let i = 0; i < qr.modules.size * qr.modules.size; i++) bits += qr.modules.data[i] ? "1" : "0";
  return { n: qr.modules.size, bits };
}
