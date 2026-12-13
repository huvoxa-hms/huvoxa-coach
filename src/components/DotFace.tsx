"use client";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import MatrixFace, { type FaceLive } from "./MatrixFace";

/**
 * The practice partner, as a living cloud of about sixteen thousand fine dots. It is not a face.
 * Resting: a slow, folding ribbon of blue and pink dots. Listening: the ribbon gathers into a calm ring that breathes
 * with the speaker's voice. Thinking: the dots swirl. Speaking: the ribbon opens and dances, each part of it answering
 * one band of the voice. Plain WebGL, no library. A device with no WebGL gets a simpler dot circle.
 */
const COLS = 170, ROWS = 96;

const VERT = `
attribute vec3 a_p;
uniform float u_t, u_cell, u_listen, u_think, u_open, u_lvl, u_jit, u_warm;
uniform vec4 u_bands;
uniform vec2 u_scale;
varying float v_a; varying vec3 v_col;
void main(){
  float s = a_p.x*2.0-1.0, w = a_p.y*2.0-1.0, seed = a_p.z;
  float t = u_t*u_jit;
  float amp = 0.25 + u_open*0.75;
  // Which band of the voice answers this part of the ribbon.
  float bnd = mix(mix(u_bands.x,u_bands.y,smoothstep(-1.0,-0.2,s)), mix(u_bands.z,u_bands.w,smoothstep(0.2,1.0,s)), smoothstep(-0.3,0.3,s));
  // The spine of the ribbon, folding slowly in space.
  vec3 C = vec3(sin(s*1.9+t*0.35)*0.62, s*0.52 + 0.22*sin(s*3.0-t*0.5), cos(s*1.6+t*0.28)*0.5);
  float phi = s*2.3 + t*0.42 + 0.6*sin(t*0.23);
  vec3 wd = normalize(vec3(cos(phi), sin(phi)*0.85, sin(phi+s)));
  float width = 0.42 + 0.26*amp + 0.10*bnd + 0.05*sin(s*5.0+t);
  vec3 pos = C + wd*w*width;
  // Fine scatter, so the sheet reads as dust and not as a surface.
  float k = seed*6.2831;
  pos += vec3(cos(k), sin(k*1.3), cos(k*0.7))*(0.012 + 0.035*amp*(0.4+seed));
  // Speaking: the ribbon ripples along its length, each stretch moved by its own band.
  pos.z += sin(s*7.0 - t*5.0)*bnd*0.16;
  pos.y += sin(s*5.0 + t*4.0 + seed*3.0)*bnd*0.08;
  // Slow turn of the whole shape, then perspective.
  float ay = t*0.17 + 0.5, ca = cos(ay), sa = sin(ay);
  pos = vec3(ca*pos.x + sa*pos.z, pos.y, -sa*pos.x + ca*pos.z);
  // Listening: the ribbon gathers into a ring that breathes with the voice.
  float th = (s+1.0)*3.14159 + t*0.35;
  float rr = 0.64 + 0.07*sin(w*5.0+t) + u_lvl*0.14*sin(th*3.0+t*3.0) + u_lvl*0.10;
  vec3 ring = vec3(cos(th)*rr, sin(th)*rr, w*0.16*(1.0+u_lvl*2.0));
  pos = mix(pos, ring, u_listen*0.82);
  // Thinking: everything swirls around the centre.
  float sw = u_think*(t*1.1 + length(pos.xy)*2.4);
  pos.xy = vec2(cos(sw)*pos.x - sin(sw)*pos.y, sin(sw)*pos.x + cos(sw)*pos.y);
  float persp = 1.0/(2.0 - pos.z*0.7);
  vec2 sp = pos.xy*persp*2.05;
  gl_Position = vec4(sp*u_scale, 0.0, 1.0);
  // Soft edges, and farther dots fade a little.
  float edge = smoothstep(1.0,0.55,abs(w)) * smoothstep(1.0,0.82,abs(s));
  float a = edge*(0.50 + 0.50*persp*1.3)*(0.55 + 0.45*seed);
  a *= 1.0 - u_think*0.25*step(0.5, fract(seed*7.0 + t*0.8));
  v_a = clamp(a,0.0,1.0);
  vec3 blue = vec3(0.40,0.38,1.0), pink = vec3(1.0,0.28,0.60);
  float m = smoothstep(-0.7,0.8, s + 0.30*sin(t*0.3 + w*1.3));
  m = clamp(m + u_open*0.18 - u_listen*0.40, 0.0, 1.0);
  v_col = mix(blue, pink, m);
  v_col = mix(v_col, vec3(1.0,0.62,0.30), u_warm*0.35);
  v_col *= 0.78 + 0.34*persp;
  gl_PointSize = v_a < 0.03 ? 0.0 : u_cell*(0.55 + 0.9*persp)*(0.7 + 0.5*seed + 0.4*bnd);
}`;
const FRAG = `
precision mediump float; varying float v_a; varying vec3 v_col;
void main(){ float d=length(gl_PointCoord-0.5)*2.0; float k=smoothstep(1.0,0.35,d); gl_FragColor=vec4(v_col, k*v_a); }`;

function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** One point per cell of a loose grid across the ribbon: its place along the ribbon, its place across it, and a random seed. */
function buildGrid(): Float32Array {
  const R = rng(11); const out: number[] = [];
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) out.push((i + R()) / COLS, (j + R()) / ROWS, R());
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
    const gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: false, antialias: false });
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
      const u = { t: U("u_t"), cell: U("u_cell"), listen: U("u_listen"), think: U("u_think"), open: U("u_open"), lvl: U("u_lvl"), jit: U("u_jit"), warm: U("u_warm"), bands: U("u_bands"), scale: U("u_scale") };
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let cell = 3, sx = 1, sy = 1;
      const fit = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2); const r = cv.getBoundingClientRect();
        const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
        cv.width = w; cv.height = h; gl.viewport(0, 0, w, h);
        cell = Math.max(2.2, Math.min(w, h) / 125);
        // Keep the shape round whatever the shape of the box.
        const m = Math.min(w, h); sx = m / w; sy = m / h;
      };
      fit(); const ro = new ResizeObserver(fit); ro.observe(cv);
      const st = { b: [0, 0, 0, 0], open: 0, listen: 0, think: 0, lvl: 0 };
      const ease = (cur: number, to: number, dt: number) => cur + (to - cur) * (1 - Math.exp(-dt * (to > cur ? 14 : 4)));
      let raf = 0, last = performance.now();
      const draw = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
        const { mode, level, bands } = live.current;
        const speaking = mode === "speaking";
        const fb = bands && bands.length === 4 ? bands : [level, level * 0.8, level * 0.6, level * 0.4];
        for (let i = 0; i < 4; i++) st.b[i] = ease(st.b[i]!, speaking ? Math.min(1, fb[i]! * 1.6) : 0, dt);
        st.open = ease(st.open, speaking ? Math.min(1, level * 3) : 0, dt);
        st.listen = ease(st.listen, mode === "listening" ? 1 : 0, dt);
        st.lvl = ease(st.lvl, mode === "listening" ? Math.min(1, level * 3) : 0, dt);
        st.think = ease(st.think, mode === "thinking" ? 1 : 0, dt);
        // Mood changes how it moves, never what it says.
        const m = moodRef.current;
        const jit = m === "anxious" ? 1.7 : m === "resistant" ? 0.7 : m === "supportive" ? 0.85 : 1;
        const warm = m === "resistant" ? 1 : m === "anxious" ? 0.6 : 0;
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(u.t, reduce ? 3 : t); gl.uniform1f(u.cell, cell);
        gl.uniform1f(u.listen, st.listen); gl.uniform1f(u.think, st.think); gl.uniform1f(u.open, st.open); gl.uniform1f(u.lvl, st.lvl);
        gl.uniform1f(u.jit, jit); gl.uniform1f(u.warm, warm);
        gl.uniform4f(u.bands, st.b[0]!, st.b[1]!, st.b[2]!, st.b[3]!); gl.uniform2f(u.scale, sx, sy);
        gl.drawArrays(gl.POINTS, 0, count);
        raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
      return () => { cancelAnimationFrame(raf); ro.disconnect(); };
    } catch (e) { console.error("Dot cloud failed, using the simple dot circle", e); setFallback(true); }
  }, [live]);
  if (fallback) return <MatrixFace live={live} mood={mood} label={label} />;
  return <canvas ref={ref} role="img" aria-label={label} style={{ width: "100%", height: "100%", display: "block" }} />;
}
