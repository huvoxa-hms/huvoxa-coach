"use client";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import MatrixFace, { type FaceLive } from "./MatrixFace";

/**
 * The practice partner's face: a fine field of about ten thousand soft dots. The face is suggested, not drawn.
 * Eyes, nose and mouth are only gentle changes in how bright and how large the dots are, so it reads as a presence
 * rather than a cartoon. The voice moves the lower face in four bands. Listening, thinking and resting each move differently.
 * Plain WebGL, no library. Only a device with no WebGL at all falls back to the older, coarser dot face.
 */
const COLS = 88, ROWS = 110;

const VERT = `
attribute vec3 a_p;
uniform float u_t, u_cell, u_listen, u_think, u_breath, u_jit, u_blink, u_warm, u_open;
uniform vec4 u_bands;
varying float v_a; varying vec3 v_col;
float g(float x, float s){ return exp(-(x*x)/(s*s)); }
void main(){
  vec2 p = a_p.xy; float seed = a_p.z;
  p *= 1.0 + u_breath*0.006*sin(u_t*0.9);
  float fy = -p.y; // screen-down coordinate, so features sit the right way up
  float r = length(vec2(p.x/0.80, p.y/0.96));
  float inside = 1.0 - smoothstep(0.90, 1.0, r);
  float edge = smoothstep(0.72, 0.95, r) * inside;
  float a = inside*(0.27 + 0.07*(0.5 - p.x*0.5 - p.y*0.3) + 0.05*sin(u_t*1.1*u_jit + p.x*5.0 + p.y*3.0 + seed*6.0)) + edge*0.16;
  // Eyes: two soft, wide glows. Barely there.
  float ey = fy + 0.26;
  a += inside*(g(p.x-0.36,0.13)+g(p.x+0.36,0.13))*g(ey,0.055)*0.26*u_blink;
  // Nose bridge: a faint column.
  a += inside*g(p.x,0.05)*smoothstep(-0.12,0.0,fy)*smoothstep(0.22,0.1,fy)*0.08;
  // Mouth region: a soft glow that the voice moves, one band per quarter of the width.
  float lo = mix(u_bands.x,u_bands.y,smoothstep(-0.34,-0.04,p.x));
  float hi = mix(u_bands.z,u_bands.w,smoothstep(0.04,0.34,p.x));
  float band = mix(lo,hi,smoothstep(-0.1,0.1,p.x));
  float mz = g(p.x,0.30)*g(fy-0.5,0.06+0.07*band);
  a += inside*mz*(0.10 + band*0.50);
  p.y += mz*band*0.018*sin(seed*30.0+u_t*20.0);
  // Listening: a slow pulse from the centre. Speaking: soft rings from the mouth. Thinking: one faint sweep.
  float d = length(p);
  a += inside*u_listen*0.28*max(0.0,sin(d*9.0-u_t*5.0))*(1.0-d);
  float dm = length(vec2(p.x, fy-0.5));
  a += inside*u_open*0.11*max(0.0,sin(dm*10.0-u_t*8.0))*(1.0-dm*0.7);
  a += inside*u_think*smoothstep(0.06,0.0,abs(fy-(-1.1+fract(u_t*0.5)*2.2)))*0.45;
  // Outside the face: a few dim dots twinkle.
  a += (1.0-inside)*step(0.9,seed)*0.20*(0.5+0.5*sin(u_t*0.9+seed*60.0));
  a = clamp(a,0.0,1.4);
  v_a = a;
  vec3 dim = vec3(0.08,0.38,0.66), hot = vec3(0.46,0.92,1.0);
  v_col = mix(dim,hot,clamp(a*1.1,0.0,1.0));
  v_col = mix(v_col, vec3(1.0,0.75,0.45), u_warm*0.30);
  gl_Position = vec4(p*0.97, 0.0, 1.0);
  gl_PointSize = a < 0.035 ? 0.0 : u_cell*(0.45 + 0.85*min(a,1.0));
}`;
const FRAG = `
precision mediump float; varying float v_a; varying vec3 v_col;
void main(){ float d=length(gl_PointCoord-0.5)*2.0; float k=smoothstep(1.0,0.15,d); gl_FragColor=vec4(v_col, k*k*clamp(v_a*1.15,0.0,1.0)); }`;

function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** A staggered grid with a little jitter, so it feels printed rather than mechanical. Each point: x, y, seed. */
function buildGrid(): Float32Array {
  const R = rng(11); const out: number[] = []; const dx = 2 / COLS, dy = 2 / ROWS;
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const x = -1 + dx * (i + 0.5 + (j % 2 ? 0.5 : 0)) + (R() - 0.5) * dx * 0.22;
    const y = -1 + dy * (j + 0.5) + (R() - 0.5) * dy * 0.22;
    out.push(x, y, R());
  }
  return new Float32Array(out);
}

type Props = { live: MutableRefObject<FaceLive>; mood?: string; label: string };

export default function DotFace({ live, mood = "neutral", label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [fallback, setFallback] = useState(false);
  const moodRef = useRef(mood);
  moodRef.current = mood;
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const gl = cv.getContext("webgl", { alpha: false, antialias: false });
    if (!gl) { setFallback(true); return; }
    try {
      const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader"); return s; };
      const prog = gl.createProgram()!; gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link");
      gl.useProgram(prog);
      const data = buildGrid(); const count = data.length / 3;
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "a_p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 12, 0);
      const U = (n: string) => gl.getUniformLocation(prog, n);
      const u = { t: U("u_t"), cell: U("u_cell"), listen: U("u_listen"), think: U("u_think"), breath: U("u_breath"), jit: U("u_jit"), blink: U("u_blink"), warm: U("u_warm"), open: U("u_open"), bands: U("u_bands") };
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.clearColor(0.024, 0.035, 0.075, 1);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let cell = 4;
      const fit = () => { const dpr = Math.min(window.devicePixelRatio || 1, 2); const r = cv.getBoundingClientRect(); const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr)); cv.width = w; cv.height = h; cell = Math.min(w / COLS, h / ROWS); gl.viewport(0, 0, w, h); };
      fit(); const ro = new ResizeObserver(fit); ro.observe(cv);
      const st = { b: [0, 0, 0, 0], open: 0, listen: 0, think: 0, blink: 0, nextBlink: 2 + Math.random() * 3 };
      const ease = (cur: number, to: number, dt: number) => cur + (to - cur) * (1 - Math.exp(-dt * (to > cur ? 26 : 8)));
      let raf = 0, last = performance.now();
      const draw = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
        const { mode, level, bands } = live.current;
        const speaking = mode === "speaking";
        const fb = bands && bands.length === 4 ? bands : [level, level * 0.8, level * 0.6, level * 0.4];
        for (let i = 0; i < 4; i++) st.b[i] = ease(st.b[i]!, speaking ? Math.min(1, fb[i]! * 1.5) : 0, dt);
        st.open = ease(st.open, speaking ? Math.min(1, level * 3) : 0, dt);
        st.listen = ease(st.listen, mode === "listening" ? Math.min(1, level * 3) : 0, dt);
        st.think = ease(st.think, mode === "thinking" ? 1 : 0, dt);
        st.nextBlink -= dt; if (st.nextBlink <= 0) { st.blink = 0.15; st.nextBlink = 2.5 + Math.random() * 4; } st.blink = Math.max(0, st.blink - dt);
        // Mood changes how it moves, never what it says. Read every frame, so changing it needs no restart.
        const m = moodRef.current;
        const jit = m === "anxious" ? 2.4 : m === "resistant" ? 0.55 : m === "supportive" ? 0.8 : 1;
        const warm = m === "resistant" ? 1 : m === "anxious" ? 0.6 : 0;
        const breath = m === "resistant" ? 0.5 : 1;
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(u.t, reduce ? 0 : t); gl.uniform1f(u.cell, cell);
        gl.uniform1f(u.listen, st.listen); gl.uniform1f(u.think, st.think); gl.uniform1f(u.breath, breath); gl.uniform1f(u.jit, jit);
        gl.uniform1f(u.blink, st.blink > 0 ? 0.1 : 1); gl.uniform1f(u.warm, warm); gl.uniform1f(u.open, st.open);
        gl.uniform4f(u.bands, st.b[0]!, st.b[1]!, st.b[2]!, st.b[3]!);
        gl.drawArrays(gl.POINTS, 0, count);
        raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
      return () => { cancelAnimationFrame(raf); ro.disconnect(); };
    } catch (e) { console.error("Dot face failed, using the coarse dot face", e); setFallback(true); }
  }, [live]);
  if (fallback) return <MatrixFace live={live} mood={mood} label={label} />;
  return <canvas ref={ref} role="img" aria-label={label} style={{ width: "100%", height: "100%", display: "block" }} />;
}
