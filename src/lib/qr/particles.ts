/**
 * Moving-dots pairing code. A cloud of dots swirls, condenses into a real QR code, holds still long enough to be
 * scanned, then dissolves and repeats. The dots are fixed to the exact QR modules during the hold, so any phone camera
 * reads it. (Apple's own pairing cloud is not a QR code and only another iPhone can read it. A browser cannot do that.)
 */
export type ParticleOpts = {
  /** "1" per dark module, row by row, n * n characters. */
  bits: string;
  n: number;
  /** Draw one frame and stop: used for reduced motion and tests. */
  phaseOverride?: "cloud" | "hold";
  onFrame?: () => void;
};

const CLOUD = 1700, CONDENSE = 1500, HOLD = 9000, DISSOLVE = 1100;
const QUIET = 4;
const ease = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));

type P = { tx: number; ty: number; a: number; b: number; r: number; s: number; dark: boolean };

export function startParticleQr(canvas: HTMLCanvasElement, opts: ParticleOpts): { stop(): void } {
  const ctx = canvas.getContext("2d")!;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const S = canvas.clientWidth || 320;
  canvas.width = Math.round(S * dpr);
  canvas.height = Math.round(S * dpr);
  ctx.scale(dpr, dpr);
  const { n, bits } = opts;
  const cell = S / (n + QUIET * 2);
  const mid = n / 2, hole = 4.5;
  const rnd = (() => { let x = 987654321; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); })();

  const ps: P[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (bits[y * n + x] !== "1") continue;
    if (Math.abs(x + 0.5 - mid) < hole && Math.abs(y + 0.5 - mid) < hole) continue;
    ps.push({ tx: (x + QUIET + 0.5) * cell, ty: (y + QUIET + 0.5) * cell, a: rnd() * Math.PI * 2, b: Math.acos(2 * rnd() - 1), r: 0.72 + rnd() * 0.28, s: rnd(), dark: true });
  }
  const modules = ps.length;
  for (let i = 0; i < Math.round(modules * 0.7); i++) ps.push({ tx: 0, ty: 0, a: rnd() * Math.PI * 2, b: Math.acos(2 * rnd() - 1), r: 0.55 + rnd() * 0.5, s: rnd(), dark: false });

  const R = S * 0.36;
  const t0 = performance.now();
  let raf = 0;
  let stopped = false;

  function phase(now: number): { name: "cloud" | "condense" | "hold" | "dissolve"; e: number; cloudT: number } {
    if (opts.phaseOverride === "hold") return { name: "hold", e: 1, cloudT: 0 };
    if (opts.phaseOverride === "cloud") return { name: "cloud", e: 0, cloudT: 3 };
    const total = CLOUD + CONDENSE + HOLD + DISSOLVE;
    const t = (now - t0) % total;
    const cloudT = (now - t0) / 1000;
    if (t < CLOUD) return { name: "cloud", e: 0, cloudT };
    if (t < CLOUD + CONDENSE) return { name: "condense", e: ease((t - CLOUD) / CONDENSE), cloudT };
    if (t < CLOUD + CONDENSE + HOLD) return { name: "hold", e: 1, cloudT };
    return { name: "dissolve", e: 1 - ease((t - CLOUD - CONDENSE - HOLD) / DISSOLVE), cloudT };
  }

  function frame(now: number) {
    if (stopped) return;
    const { e, name, cloudT } = phase(now);
    ctx.clearRect(0, 0, S, S);
    const g = ctx.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, "#08142b"); g.addColorStop(1, "#0b6a72");
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.roundRect(0, 0, S, S, S * 0.09); ctx.fill();

    const rot = cloudT * 0.55;
    const cx = S / 2, cy = S / 2;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]!;
      // Position in the cloud: a sphere that turns, with a slow wobble so it feels alive.
      const wob = 1 + 0.05 * Math.sin(cloudT * 1.7 + p.s * 12);
      const ang = p.a + rot * (0.6 + p.s * 0.8);
      const sx = Math.sin(p.b) * Math.cos(ang), sz = Math.sin(p.b) * Math.sin(ang), sy = Math.cos(p.b);
      const rr = R * p.r * wob;
      const px = cx + sx * rr, py = cy + sy * rr * 0.96;
      const depth = (sz + 1) / 2; // 0 far, 1 near
      let x: number, y: number, rad: number, alpha: number, col: string;
      if (p.dark) {
        x = px + (p.tx - px) * e; y = py + (p.ty - py) * e;
        rad = (0.9 + depth * 1.1) * (1 - e) + cell * 0.47 * e;
        alpha = 0.45 + depth * 0.45 + (1 - (0.45 + depth * 0.45)) * e;
        const k = e;
        col = `rgba(${Math.round(60 + (8 - 60) * k)},${Math.round(140 + (20 - 140) * k)},${Math.round(230 + (43 - 230) * k)},${alpha})`;
        if (e >= 1) { ctx.fillStyle = g; ctx.globalAlpha = 1; } else { ctx.fillStyle = col; ctx.globalAlpha = 1; }
      } else {
        x = px; y = py; rad = 0.7 + depth * 1.0;
        alpha = (0.35 + depth * 0.5) * (1 - e);
        if (alpha < 0.02) continue;
        ctx.fillStyle = `rgba(70,150,235,${alpha})`;
      }
      ctx.beginPath(); ctx.arc(x, y, Math.max(rad, 0.2), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Centre mark appears with the code.
    if (e > 0.05) {
      const r = hole * cell * 0.9;
      ctx.globalAlpha = e;
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.font = `700 ${r * 0.95}px Sora, system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("H", cx, cy + r * 0.04);
      ctx.globalAlpha = 1;
    }
    opts.onFrame?.();
    if (!opts.phaseOverride) raf = requestAnimationFrame(frame);
    void name;
  }
  if (opts.phaseOverride) frame(performance.now()); else raf = requestAnimationFrame(frame);
  return { stop() { stopped = true; cancelAnimationFrame(raf); } };
}

/** Module matrix as a bit string, for the client. */
export function qrBits(modules: { size: number; data: ArrayLike<number | boolean> }): { n: number; bits: string } {
  let bits = "";
  for (let i = 0; i < modules.size * modules.size; i++) bits += modules.data[i] ? "1" : "0";
  return { n: modules.size, bits };
}
