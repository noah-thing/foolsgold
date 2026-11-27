import { useEffect, useRef } from 'react';
import { useReducedMotion } from '../lib/hooks.ts';

// Two identical chests drawn as a few thousand dots each: the real one cool, the twin burning.
// Raw WebGL, one draw call per chest, additive blending so dense edges run white hot.

const W = 2.4, H = 0.95, D = 1.3, R = D / 2, STEP = 0.066;

interface Cloud {
  data: Float32Array; // x y z nx ny nz heat seed
  count: number;
}

function buildChest(): Cloud {
  const out: number[] = [];
  const jitter = () => (Math.random() - 0.5) * 0.008;
  const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, heat: number) =>
    out.push(x + jitter(), y + jitter(), z + jitter(), nx, ny, nz, heat, Math.random());

  const band = (x: number) => Math.abs(Math.abs(x) - 0.78) < 0.07;
  const lock = (x: number, y: number) => Math.abs(x) < 0.17 && y > 0.45 && y < 0.88;
  const base = () => 0.12 + Math.random() * 0.3;

  for (let x = -W / 2; x <= W / 2 + 1e-6; x += STEP) {
    for (let y = 0; y <= H + 1e-6; y += STEP) {
      const h = base() + y / H * 0.2 + (band(x) ? 0.45 : 0) + (lock(x, y) ? 0.7 : 0) + (y < STEP ? 0.3 : 0);
      put(x, y, D / 2 + (band(x) || lock(x, y) ? 0.02 : 0), 0, 0, 1, h);
      put(x, y, -D / 2, 0, 0, -1, base() + (band(x) ? 0.4 : 0));
    }
  }
  for (let z = -D / 2; z <= D / 2 + 1e-6; z += STEP) {
    for (let y = 0; y <= H + 1e-6; y += STEP) {
      const edge = Math.abs(Math.abs(z) - D / 2) < STEP || y < STEP ? 0.35 : 0;
      put(W / 2, y, z, 1, 0, 0, base() + edge);
      put(-W / 2, y, z, -1, 0, 0, base() + edge);
    }
  }
  // The lid, a half cylinder along x, hinged at the back.
  const arcSteps = Math.round((Math.PI * R) / STEP);
  for (let x = -W / 2; x <= W / 2 + 1e-6; x += STEP) {
    for (let i = 0; i <= arcSteps; i++) {
      const t = (i / arcSteps) * Math.PI;
      const ny = Math.sin(t), nz = Math.cos(t);
      const rim = i === 0 || i === arcSteps ? 0.5 : 0;
      put(x, H + 0.03 + R * ny * 0.62, R * nz, 0, ny, nz, base() + 0.25 + (band(x) ? 0.5 : 0) + rim + ny * 0.15);
    }
  }
  for (const side of [-1, 1]) {
    for (let y = 0; y <= R * 0.62; y += STEP) {
      const half = Math.sqrt(Math.max(0, 1 - (y / (R * 0.62)) ** 2)) * R;
      for (let z = -half; z <= half; z += STEP) put((side * W) / 2, H + 0.03 + y, z, side, 0, 0, base() + 0.3);
    }
  }
  return { data: new Float32Array(out), count: out.length / 8 };
}

const VS = `
attribute vec3 aPos; attribute vec3 aNor; attribute float aHeat; attribute float aSeed;
uniform float uYaw; uniform float uPitch; uniform vec2 uOffset; uniform float uAspect;
uniform float uScale; uniform float uSize; uniform float uTime; uniform float uTwin; uniform float uPulse;
varying vec3 vCol; varying float vAlpha;

vec3 ramp(float t) {
  vec3 ultra = vec3(0.05, 0.035, 0.80);
  vec3 cobalt = vec3(0.08, 0.16, 0.88);
  vec3 magenta = vec3(0.66, 0.10, 0.30);
  vec3 coral = vec3(0.90, 0.40, 0.33);
  vec3 hot = vec3(1.0, 0.94, 0.86);
  if (t < 0.35) return mix(ultra, cobalt, t / 0.35);
  if (t < 0.58) return mix(cobalt, magenta, (t - 0.35) / 0.23);
  if (t < 0.8) return mix(magenta, coral, (t - 0.58) / 0.22);
  return mix(coral, hot, (t - 0.8) / 0.2);
}

void main() {
  vec3 p = aPos - vec3(0.0, 0.68, 0.0);
  float cy = cos(uYaw), sy = sin(uYaw), cp = cos(uPitch), sp = sin(uPitch);
  vec3 q = vec3(cy * p.x + sy * p.z, p.y, -sy * p.x + cy * p.z);
  q = vec3(q.x, cp * q.y - sp * q.z, sp * q.y + cp * q.z);
  vec3 n = vec3(cy * aNor.x + sy * aNor.z, aNor.y, -sy * aNor.x + cy * aNor.z);
  n = vec3(n.x, cp * n.y - sp * n.z, sp * n.y + cp * n.z);

  float z = 5.2 - q.z;
  vec2 xy = q.xy * (3.4 / z) * uScale + uOffset;
  gl_Position = vec4(xy.x / uAspect, xy.y, 0.0, 1.0);
  gl_PointSize = uSize * (3.4 / z) * (0.8 + aSeed * 0.45);

  float facing = n.z;
  float light = clamp(dot(n, normalize(vec3(-0.4, 0.7, 0.6))), 0.0, 1.0);
  float rim = pow(1.0 - abs(facing), 2.0);
  float shade = 0.28 + light * 0.72;

  vec3 cool = mix(vec3(0.05, 0.05, 0.62), vec3(0.10, 0.20, 0.95), light);
  cool += vec3(0.09, 0.80, 0.75) * (rim * 0.45 + smoothstep(0.5, 0.85, aHeat) * 0.75) + vec3(0.45, 0.52, 1.0) * aHeat * 0.25;

  float flicker = sin(uTime * 3.1 + aSeed * 40.0) * 0.06 + sin(uTime * 0.7 + aPos.x * 3.0) * 0.08;
  float heat = clamp(aHeat * 0.95 + rim * 0.55 + light * 0.25 + flicker + uPulse * 0.35, 0.0, 1.0);
  vec3 burn = ramp(heat) * (0.6 + light * 0.7);

  vCol = mix(cool * shade, burn, uTwin);
  vAlpha = facing < -0.15 ? 0.22 : 1.0;
}`;

const FS = `
precision mediump float;
varying vec3 vCol; varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.22, 0.48, d)) * vAlpha;
  if (a <= 0.01) discard;
  gl_FragColor = vec4(vCol * a, a);
}`;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
  return s;
}

interface Props {
  /** Bump to make the twin flare, e.g. when a new switch lands. */
  pulse?: number;
  className?: string;
  onFail?: () => void;
}

export function ChestField({ pulse = 0, className, onFail }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();
  const pulseAt = useRef(-1e9);
  const lastPulse = useRef(pulse);

  useEffect(() => {
    if (pulse !== lastPulse.current) {
      lastPulse.current = pulse;
      pulseAt.current = performance.now();
    }
  }, [pulse]);

  useEffect(() => {
    const el = canvas.current!;
    const gl = el.getContext('webgl', { antialias: false, premultipliedAlpha: true, alpha: true });
    if (!gl) {
      onFail?.();
      return;
    }
    let program: WebGLProgram;
    try {
      program = gl.createProgram()!;
      gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VS));
      gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('link');
    } catch {
      onFail?.();
      return;
    }
    gl.useProgram(program);

    const cloud = buildChest();
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, cloud.data, gl.STATIC_DRAW);
    const attr = (name: string, size: number, offset: number) => {
      const loc = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 32, offset * 4);
    };
    attr('aPos', 3, 0);
    attr('aNor', 3, 3);
    attr('aHeat', 1, 6);
    attr('aSeed', 1, 7);
    const u = (name: string) => gl.getUniformLocation(program, name);
    const uYaw = u('uYaw'), uPitch = u('uPitch'), uOffset = u('uOffset'), uAspect = u('uAspect');
    const uScale = u('uScale'), uSize = u('uSize'), uTime = u('uTime'), uTwin = u('uTwin'), uPulse = u('uPulse');

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.clearColor(0, 0, 0, 0);

    let aspect = 1, dpr = 1, stacked = false;
    const fit = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = el.clientWidth, h = el.clientHeight;
      el.width = Math.max(1, Math.round(w * dpr));
      el.height = Math.max(1, Math.round(h * dpr));
      aspect = w / Math.max(1, h);
      stacked = aspect < 1.15;
      gl.viewport(0, 0, el.width, el.height);
    };
    fit();
    const ro = new ResizeObserver(() => {
      fit();
      if (reduce) draw(0.9);
    });
    ro.observe(el);

    let pointerX = 0;
    const onPointer = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pointerX = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    };
    window.addEventListener('pointermove', onPointer, { passive: true });

    let smoothX = 0;
    const draw = (t: number) => {
      gl.clear(gl.COLOR_BUFFER_BIT);
      smoothX += (pointerX - smoothX) * 0.04;
      const yaw = -0.45 + Math.sin(t * 0.12) * 0.55 + smoothX * 0.25;
      const scale = stacked ? Math.min(0.52, aspect * 0.6) : Math.min(0.9, aspect * 0.4);
      const sinceP = (performance.now() - pulseAt.current) / 1000;
      gl.uniform1f(uYaw, yaw);
      gl.uniform1f(uPitch, 0.36);
      gl.uniform1f(uAspect, aspect);
      gl.uniform1f(uScale, scale);
      gl.uniform1f(uSize, 5.2 * dpr * (el.clientWidth < 500 ? 0.75 : 1));
      gl.uniform1f(uTime, t);
      gl.uniform1f(uPulse, sinceP < 1.6 ? Math.sin((sinceP / 1.6) * Math.PI) : 0);
      const spread = stacked ? 0 : aspect * 0.5;
      const lift = stacked ? 0.48 : 0;
      const rise = stacked ? 0 : 0.14;
      gl.uniform1f(uTwin, 0);
      gl.uniform2f(uOffset, -spread, lift + rise);
      gl.drawArrays(gl.POINTS, 0, cloud.count);
      gl.uniform1f(uTwin, 1);
      gl.uniform2f(uOffset, spread, -lift + rise);
      gl.drawArrays(gl.POINTS, 0, cloud.count);
    };

    let raf = 0, visible = true;
    const t0 = performance.now();
    const loop = () => {
      raf = 0;
      if (!visible || document.hidden) return;
      draw((performance.now() - t0) / 1000);
      raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!reduce && !raf && visible && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = Boolean(e?.isIntersecting);
      kick();
    });
    io.observe(el);
    document.addEventListener('visibilitychange', kick);
    if (reduce) draw(0.9);
    else kick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', kick);
      window.removeEventListener('pointermove', onPointer);
      gl.deleteBuffer(buf);
      gl.deleteProgram(program);
    };
  }, [reduce, onFail]);

  return <canvas ref={canvas} className={className} aria-hidden="true" />;
}
