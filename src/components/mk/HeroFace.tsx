"use client";
import { useEffect, useRef } from "react";
import DotFace from "@/components/DotFace";
import type { FaceLive } from "@/components/MatrixFace";

/** The practice partner, shown on the home page as a quiet loop: it listens, thinks, then speaks. Pure animation, no microphone, no network. */
export default function HeroFace() {
  const live = useRef<FaceLive>({ mode: "idle", level: 0 });
  useEffect(() => {
    const t0 = performance.now();
    const id = window.setInterval(() => {
      const t = ((performance.now() - t0) / 1000) % 12;
      if (t < 2.5) live.current = { mode: "idle", level: 0 };
      else if (t < 5) live.current = { mode: "listening", level: 0.25 + 0.2 * Math.abs(Math.sin(t * 5.1)) };
      else if (t < 6.5) live.current = { mode: "thinking", level: 0 };
      else if (t < 11) { const l = 0.3 + 0.35 * Math.abs(Math.sin(t * 7.3)) * Math.abs(Math.sin(t * 2.3)); live.current = { mode: "speaking", level: l, bands: [l, l * 0.8 * Math.abs(Math.sin(t * 9)), l * 0.6 * Math.abs(Math.cos(t * 6)), l * 0.4 * Math.abs(Math.sin(t * 12))] }; }
      else live.current = { mode: "idle", level: 0 };
    }, 60);
    return () => window.clearInterval(id);
  }, []);
  return <DotFace live={live} mood="neutral" label="An animated face made of dots, the practice partner" />;
}
