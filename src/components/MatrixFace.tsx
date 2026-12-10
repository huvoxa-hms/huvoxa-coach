"use client";
import { useEffect, useRef, type MutableRefObject } from "react";

/**
 * A face made of dots, drawn on a canvas. It is not a person and does not try to look like one.
 * It moves with the voice: the mouth opens with the loudness of the speaker, the eyes blink,
 * and the whole face changes behaviour for listening, thinking, speaking and resting.
 * The caller updates `live.current` (mode and level) as often as it likes. Nothing here re-renders React.
 */
export type FaceMode = "idle" | "listening" | "thinking" | "speaking";
export type FaceLive = { mode: FaceMode; level: number };

const COLS = 31, ROWS = 39;

function accentRgb(el: HTMLElement): [number, number, number] {
  const v = getComputedStyle(el).getPropertyValue("--accent").trim();
  const m = /^#?([0-9a-f]{6})$/i.exec(v);
  if (!m) return [74, 210, 228];
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export default function MatrixFace({ live, mood = "neutral", label }: { live: MutableRefObject<FaceLive>; mood?: string; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d")!;
    const rgb = accentRgb(cv);
    let raf = 0, w = 0, h = 0;
    let open = 0, listen = 0, blink = 0, nextBlink = 2 + Math.random() * 3;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = cv.getBoundingClientRect();
      w = r.width; h = r.height;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(cv);
    // Mood nudges the brows and the corners of the mouth. It never changes what the persona says.
    const browDrop = mood === "resistant" ? 0.06 : mood === "sceptical" ? 0.03 : 0;
    const browLift = mood === "anxious" ? 0.05 : 0;
    const smile = mood === "supportive" ? 0.05 : mood === "resistant" ? -0.03 : 0;
    const jitter = mood === "anxious" ? 1.8 : 1;
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
      const { mode, level } = live.current;
      const target = mode === "speaking" ? Math.min(1, level * 3.2) : 0;
      open += (target - open) * Math.min(1, dt * 18);
      listen += ((mode === "listening" ? Math.min(1, level * 3) : 0) - listen) * Math.min(1, dt * 10);
      nextBlink -= dt; if (nextBlink <= 0) { blink = 0.16; nextBlink = 2.5 + Math.random() * 4; }
      blink = Math.max(0, blink - dt);
      ctx.clearRect(0, 0, w, h);
      const cw = w / COLS, ch = h / ROWS, cell = Math.min(cw, ch);
      const scanRow = mode === "thinking" ? ((t * 0.9) % 1) : -1;
      for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
        const x = (i / (COLS - 1)) * 2 - 1, y = (j / (ROWS - 1)) * 2 - 1;
        const inFace = (x / 0.8) ** 2 + (y / 0.96) ** 2 <= 1;
        let a = 0;
        if (inFace) {
          a = 0.16 + 0.05 * Math.sin(t * 1.3 * jitter + i * 0.6 + j * 0.4);
          // Eyes: two bright bars that close for a blink.
          for (const ex of [-0.38, 0.38]) {
            const eyeH = (blink > 0 ? 0.01 : mood === "resistant" ? 0.035 : 0.06);
            const eyeY = -0.26 + (ex < 0 ? 0 : 0);
            if (Math.abs(x - ex) < 0.17 && Math.abs(y - eyeY) < eyeH) a = 0.95;
            // Brows
            const bx = (x - ex) * (ex < 0 ? 1 : -1);
            if (Math.abs(x - ex) < 0.2 && Math.abs(y - (eyeY - 0.17 + browDrop - browLift + bx * 0.12)) < 0.018) a = Math.max(a, 0.6);
          }
          // Nose
          if (Math.abs(x) < 0.035 && y > -0.12 && y < 0.14) a = Math.max(a, 0.4);
          // Mouth: a line that opens with the voice.
          const mx = Math.abs(x) / 0.34;
          if (mx <= 1) {
            const curve = smile * (mx * mx) * -1;
            const half = 0.022 + open * 0.15 * (1 - mx * mx * 0.6);
            if (Math.abs(y - (0.5 + curve)) < half) a = 0.98;
          }
          // Listening: a soft pulse from the centre that follows the speaker's loudness.
          if (listen > 0.01) { const d = Math.hypot(x, y); a += listen * 0.35 * Math.max(0, Math.sin(d * 9 - t * 6)); }
          // Speaking: ripples out from the mouth.
          if (open > 0.05) { const d = Math.hypot(x, y - 0.5); a += open * 0.22 * Math.max(0, Math.sin(d * 10 - t * 9)); }
          // Thinking: one bright line sweeping down the face.
          if (scanRow >= 0) { const dy = Math.abs((y + 1) / 2 - scanRow); if (dy < 0.05) a += (0.05 - dy) * 9; }
        } else {
          // Outside the face: a few dim, slowly falling dots, like rain on a screen.
          const k = Math.sin(i * 12.9898 + 78.233) * 43758.5453; const seed = k - Math.floor(k);
          const pos = (t * (0.08 + seed * 0.12) + seed * 7) % 1;
          const d = Math.abs((j / ROWS) - pos);
          a = d < 0.05 ? (0.05 - d) * 3 : 0;
        }
        a = Math.max(0, Math.min(1, reduce ? Math.max(a, 0) * 0.9 : a));
        if (a < 0.04) continue;
        const s = cell * (0.22 + 0.26 * a);
        ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
        ctx.fillRect(i * cw + cw / 2 - s / 2, j * ch + ch / 2 - s / 2, s, s);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [live, mood]);
  return <canvas ref={ref} role="img" aria-label={label} style={{ width: "100%", height: "100%", display: "block" }} />;
}
