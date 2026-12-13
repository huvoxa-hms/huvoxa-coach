"use client";
import { useEffect, useRef, type MutableRefObject } from "react";

/**
 * The simple dot fallback: a round matrix of dots that moves with the voice. It has no face.
 * The caller updates `live.current` (mode and level) as often as it likes. Nothing here re-renders React.
 */
export type FaceMode = "idle" | "listening" | "thinking" | "speaking";
/** bands: optional four-band voice spectrum (low to high), used by the particle face for a richer response. */
export type FaceLive = { mode: FaceMode; level: number; bands?: number[] };

const COLS = 41, ROWS = 41;

/** The simple fallback: a round matrix of dots. Resting it breathes, listening it pulses inward, thinking it turns, speaking it opens with the voice. */
export default function MatrixFace({ live, label }: { live: MutableRefObject<FaceLive>; mood?: string; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    let raf = 0, w = 0, h = 0, open = 0, listen = 0;
    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = cv.getBoundingClientRect();
      w = r.width; h = r.height;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(cv);
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
      const { mode, level } = live.current;
      open += ((mode === "speaking" ? Math.min(1, level * 3) : 0) - open) * Math.min(1, dt * 10);
      listen += ((mode === "listening" ? 1 : 0) - listen) * Math.min(1, dt * 6);
      ctx.clearRect(0, 0, w, h);
      const size = Math.min(w, h), cell = size / COLS, ox = (w - size) / 2, oy = (h - size) / 2;
      for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
        const x = (i / (COLS - 1)) * 2 - 1, y = (j / (ROWS - 1)) * 2 - 1;
        const d = Math.hypot(x, y);
        const radius = 0.78 + 0.05 * Math.sin(t * 0.9) + open * 0.16 * Math.sin(d * 8 - t * 7) - listen * 0.14;
        if (d > radius) continue;
        const swirl = mode === "thinking" ? 0.5 + 0.5 * Math.sin(Math.atan2(y, x) * 3 + t * 3 - d * 4) : 0;
        const a = Math.min(1, 0.3 + 0.35 * (1 - d) + 0.3 * swirl + open * 0.3 * Math.max(0, Math.sin(d * 9 - t * 8)) + listen * 0.25 * Math.max(0, Math.sin(d * 8 + t * 4)));
        const mix = (x + 1) / 2;
        ctx.fillStyle = `rgba(${Math.round(76 + 160 * mix)},${Math.round(66 - 20 * mix)},${Math.round(200 - 110 * mix)},${a})`;
        const r = cell * (0.16 + 0.2 * a);
        ctx.beginPath(); ctx.arc(ox + i * cell + cell / 2, oy + j * cell + cell / 2, r, 0, 6.2832); ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [live]);
  return <canvas ref={ref} role="img" aria-label={label} style={{ width: "100%", height: "100%", display: "block" }} />;
}
