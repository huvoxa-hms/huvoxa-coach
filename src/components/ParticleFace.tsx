"use client";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import MatrixFace, { type FaceLive } from "./MatrixFace";

/**
 * A head and shoulders made of about nine thousand glowing points. It is not a portrait of anyone.
 * Two soft lights are the eyes. Across the lower face runs a band of light that ripples with the four
 * bands of the speaking voice, like a living equaliser. Listening, thinking and resting each move differently.
 * Drawn with plain WebGL (no library). If the device cannot do it, the simpler dot face is shown instead.
 */
const VERT = `
attribute vec3 a_pos; attribute vec4 a_meta; attribute float a_bx;
uniform float u_t, u_aspect, u_px, u_listen, u_think, u_breath, u_jit, u_blink, u_yaw, u_warm;
uniform vec4 u_bands;
varying float v_a; varying vec3 v_col;
void main(){
  vec3 p = a_pos;
  float kind=a_meta.x, seed=a_meta.y, fade=a_meta.z, band=a_meta.w;
  float br = 0.5+0.5*sin(u_t*0.9);
  p *= 1.0 + u_breath*0.012*br;
  p += normalize(p+vec3(0.0001,0.0001,0.0001))*sin(seed*91.7+u_t*(0.5+seed))*0.005*u_jit;
  p *= 1.0 - u_listen*0.022*(0.5+0.5*sin(length(p.xy)*8.0-u_t*5.0));
  float lo = mix(u_bands.x,u_bands.y,smoothstep(0.0,0.4,a_bx));
  float hi = mix(u_bands.z,u_bands.w,smoothstep(0.6,1.0,a_bx));
  float amp = mix(lo,hi,smoothstep(0.35,0.65,a_bx));
  float disp = band*amp;
  p.z += disp*0.14*(0.6+0.4*sin(a_bx*14.0+u_t*13.0));
  p.y += disp*0.035*sin(seed*40.0+u_t*18.0);
  float sweep = u_think*smoothstep(0.14,0.0,abs(p.y-(1.2-fract(u_t*0.42)*2.6)))*step(kind,2.5);
  if(kind>2.5){ p.y = (p.y-0.5)*u_blink+0.5; }
  float cy=cos(u_yaw), sy=sin(u_yaw);
  p = vec3(cy*p.x+sy*p.z, p.y, -sy*p.x+cy*p.z);
  float s = 2.6/(3.0-p.z);
  gl_Position = vec4(p.x*s*0.55/u_aspect, (p.y+0.12)*s*0.55, -p.z*0.1, 1.0);
  float front = smoothstep(-0.25,0.75,p.z);
  float rim = pow(1.0-clamp(p.z/0.7,0.0,1.0),2.0)*0.22*step(kind,0.5);
  float a = fade*(0.30+0.36*front+rim) + band*(0.18+amp*1.3) + sweep*0.9;
  if(kind>2.5) a = 0.95+0.2*u_blink;
  v_a = clamp(a,0.0,1.6);
  vec3 dim = vec3(0.10,0.42,0.72), hot = vec3(0.50,0.93,1.0);
  v_col = mix(dim,hot,clamp(v_a,0.0,1.0));
  v_col = mix(v_col, vec3(1.0,0.74,0.42), u_warm*0.35);
  if(kind>2.5) v_col = vec3(0.85,0.98,1.0);
  gl_PointSize = (2.0 + (kind>2.5?1.8:0.0) + band*amp*2.4 + sweep*1.2) * s * u_px;
}`;
const FRAG = `
precision mediump float; varying float v_a; varying vec3 v_col;
void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.0,d); a*=a; gl_FragColor=vec4(v_col,a*v_a); }`;

function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Builds the point cloud once. Each point: x y z, kind (0 head, 1 neck, 2 shoulders and dust, 3 eye), seed, fade, band weight, band position. */
function buildCloud(): Float32Array {
  const R = rng(7); const out: number[] = [];
  const gauss = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(2 * Math.PI * R());
  const dir = () => { const x = gauss(), y = gauss(), z = gauss(); const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l] as const; };
  const cy = 0.38, rx = 0.58, ry = 0.78, rz = 0.62;
  const surfaceZ = (x: number, y: number) => rz * Math.sqrt(Math.max(0.02, 1 - (x / rx) ** 2 - ((y - cy) / ry) ** 2));
  const push = (x: number, y: number, z: number, kind: number, fade: number, band = 0, bx = 0.5) => out.push(x, y, z, kind, R(), fade, band, bx);
  // Head: front-weighted so the face reads clearly.
  for (let n = 0; n < 5600;) {
    const [dx, dy, dz] = dir(); if (dz < 0 && R() > 0.5) continue; n++;
    const jaw = dy < 0 ? 1 - 0.3 * smooth(0, 1, -dy) : 1;
    const x = rx * dx * jaw, y = cy + ry * dy, z = rz * dz * (dy < 0 ? 1 - 0.12 * smooth(0, 1, -dy) : 1);
    const band = dz > 0.2 ? Math.exp(-(((y + 0.1) / 0.09) ** 2)) : 0;
    push(x, y, z, 0, 1, band, Math.max(0, Math.min(1, (x + 0.42) / 0.84)));
  }
  // The voice band: a dense line across the lower face, always faintly lit, opens up with the voice.
  for (let n = 0; n < 700; n++) {
    const x = (R() * 2 - 1) * 0.4, y = -0.1 + gauss() * 0.035, z = surfaceZ(x, y) + 0.01;
    push(x, y, z, 0, 0.9, 1, Math.max(0, Math.min(1, (x + 0.42) / 0.84)));
  }
  // Eyes: two small clusters of bright points.
  for (const ex of [-0.25, 0.25]) for (let n = 0; n < 90; n++) {
    const x = ex + gauss() * 0.045, y = 0.5 + gauss() * 0.014; push(x, y, surfaceZ(x, y) + 0.012, 3, 1);
  }
  // Neck.
  for (let n = 0; n < 700; n++) { const a = R() * Math.PI * 2, y = -0.62 + R() * 0.45; push(0.25 * Math.sin(a), y, 0.22 * Math.cos(a), 1, 0.7 * (1 - smooth(-0.6, -0.15, y) * 0.0)); }
  // Shoulders fade into dust at the sides and bottom.
  for (let n = 0; n < 2400; n++) {
    const [dx, dy, dz] = dir(); const up = Math.abs(dy);
    const x = 1.25 * dx, y = -0.98 + 0.38 * up, z = 0.5 * dz;
    if (Math.abs(x) < 0.28 && y > -0.7) continue;
    push(x, y, z, 2, 0.75 * (1 - smooth(0.35, 1.0, Math.abs(dx))) * (0.4 + 0.6 * up));
  }
  // A little dust around the head.
  for (let n = 0; n < 700; n++) { const [dx, dy, dz] = dir(); const r = 0.9 + R() * 0.8; push(dx * r, 0.3 + dy * r * 1.05, dz * r * 0.7, 2, 0.28); }
  return new Float32Array(out);
}

type Props = { live: MutableRefObject<FaceLive>; mood?: string; label: string };

export default function ParticleFace({ live, mood = "neutral", label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const gl = cv.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" });
    if (!gl) { setFallback(true); return; }
    try {
      const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader"); return s; };
      const prog = gl.createProgram()!; gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link");
      gl.useProgram(prog);
      const data = buildCloud(); const count = data.length / 8;
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const attr = (name: string, size: number, off: number) => { const l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 32, off * 4); };
      attr("a_pos", 3, 0); attr("a_meta", 4, 3); attr("a_bx", 1, 7);
      // a_meta is (kind, seed, fade, band): floats 3..6. a_bx is float 7.
      const U = (n: string) => gl.getUniformLocation(prog, n);
      const u = { t: U("u_t"), aspect: U("u_aspect"), px: U("u_px"), listen: U("u_listen"), think: U("u_think"), breath: U("u_breath"), jit: U("u_jit"), blink: U("u_blink"), yaw: U("u_yaw"), warm: U("u_warm"), bands: U("u_bands") };
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.clearColor(0.024, 0.035, 0.075, 1);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const jit = mood === "anxious" ? 2.4 : mood === "resistant" ? 0.55 : mood === "supportive" ? 0.8 : 1;
      const warm = mood === "resistant" ? 1 : mood === "anxious" ? 0.6 : 0;
      const breath = mood === "resistant" ? 0.5 : 1;
      let w = 1, h = 1, px = 1;
      const fit = () => { const dpr = Math.min(window.devicePixelRatio || 1, 2); const r = cv.getBoundingClientRect(); w = Math.max(1, Math.round(r.width * dpr)); h = Math.max(1, Math.round(r.height * dpr)); cv.width = w; cv.height = h; px = h / 420; gl.viewport(0, 0, w, h); };
      fit(); const ro = new ResizeObserver(fit); ro.observe(cv);
      const st = { level: 0, b: [0, 0, 0, 0], listen: 0, think: 0, blink: 0, nextBlink: 2 + Math.random() * 3, yaw: 0 };
      const ease = (cur: number, to: number, dt: number) => cur + (to - cur) * (1 - Math.exp(-dt * (to > cur ? 28 : 8)));
      let raf = 0, last = performance.now();
      const draw = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
        const { mode, level, bands } = live.current;
        const speaking = mode === "speaking";
        const fb = bands && bands.length === 4 ? bands : [level, level * 0.8, level * 0.6, level * 0.4];
        for (let i = 0; i < 4; i++) st.b[i] = ease(st.b[i]!, speaking ? Math.min(1, fb[i]! * 1.6) : 0, dt);
        st.listen = ease(st.listen, mode === "listening" ? Math.min(1, level * 3) : 0, dt);
        st.think = ease(st.think, mode === "thinking" ? 1 : 0, dt);
        st.nextBlink -= dt; if (st.nextBlink <= 0) { st.blink = 0.15; st.nextBlink = 2.5 + Math.random() * 4; } st.blink = Math.max(0, st.blink - dt);
        // The head drifts slowly and turns a little toward you when it speaks.
        const yawTo = (reduce ? 0 : 0.2 * Math.sin(t * 0.23)) * (speaking ? 0.35 : 1) + (mode === "thinking" ? 0.12 : 0);
        st.yaw += (yawTo - st.yaw) * (1 - Math.exp(-dt * 3));
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(u.t, reduce ? 0 : t); gl.uniform1f(u.aspect, w / h); gl.uniform1f(u.px, px);
        gl.uniform1f(u.listen, st.listen); gl.uniform1f(u.think, st.think); gl.uniform1f(u.breath, breath); gl.uniform1f(u.jit, jit);
        gl.uniform1f(u.blink, st.blink > 0 ? 0.08 : 1); gl.uniform1f(u.yaw, st.yaw); gl.uniform1f(u.warm, warm);
        gl.uniform4f(u.bands, st.b[0]!, st.b[1]!, st.b[2]!, st.b[3]!);
        gl.drawArrays(gl.POINTS, 0, count);
        raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
      return () => { cancelAnimationFrame(raf); ro.disconnect(); gl.getExtension("WEBGL_lose_context")?.loseContext(); };
    } catch (e) { console.error("Particle face failed, using the dot face", e); setFallback(true); }
  }, [live, mood]);
  if (fallback) return <MatrixFace live={live} mood={mood} label={label} />;
  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <canvas ref={ref} role="img" aria-label={label} style={{ width: "100%", height: "100%", display: "block" }} />
      <div aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(6,9,19,.75) 100%)" }} />
    </div>
  );
}
