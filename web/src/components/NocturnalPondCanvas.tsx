"use client";

import { useEffect, useRef, useState } from "react";

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  char: string;
  color: string;
  size: number;
}

const WATER_GLYPHS = ["~", "≈", "·", "°", "˜", "·", "~"];
const FIREFLY_CHARS = ["✦", "*", "✧", "·"];
const FIREFLY_COLORS = ["#fbbf24", "#fde68a", "#a3e635"];

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
uniform sampler2D u_tex;
uniform float u_time;
uniform vec2 u_res;
uniform vec2 u_img;
varying vec2 v_uv;

void main() {
  // Aspect-correct object-cover UV mapping
  float canvasAspect = u_res.x / max(u_res.y, 1.0);
  float imgAspect = u_img.x / max(u_img.y, 1.0);
  vec2 uv = v_uv;
  if (canvasAspect > imgAspect) {
    float scale = imgAspect / canvasAspect;
    uv.y = (uv.y - 0.5) * scale + 0.5;
  } else {
    float scale = canvasAspect / imgAspect;
    uv.x = (uv.x - 0.5) * scale + 0.5;
  }

  // 1. Gentle shoreline reed wind sway (left & right gutters)
  float edgeMask = smoothstep(0.30, 0.08, uv.x) + smoothstep(0.70, 0.92, uv.x);
  float reedHeightMask = smoothstep(0.18, 0.85, uv.y);
  float wind = sin(u_time * 1.15 + uv.y * 8.0 + uv.x * 4.0) * 0.0028 * edgeMask * reedHeightMask;
  uv.x += wind;

  // 2. Living nocturnal pond water ripple distortion (lower half of scene)
  float waterMask = smoothstep(0.49, 0.57, uv.y);
  float rippleA = sin(uv.y * 62.0 - u_time * 1.7 + uv.x * 9.0);
  float rippleB = cos(uv.y * 95.0 + u_time * 1.15 - uv.x * 14.0);
  uv.x += (rippleA * 0.0019 + rippleB * 0.0011) * waterMask;
  uv.y += (rippleA * 0.0007) * waterMask;

  vec2 clampedUv = clamp(uv, 0.002, 0.998);
  vec4 tex = texture2D(u_tex, clampedUv);
  vec3 col = tex.rgb;

  // 3. Subtle moonlight water glints along ripple crests
  float glint = max(0.0, rippleA * rippleB) * waterMask;
  float centerMoon = exp(-pow((uv.x - 0.62) * 3.8, 2.0));
  col += vec3(0.07, 0.16, 0.19) * glint * (0.35 + 0.85 * centerMoon);

  // 4. Organic breathing glow on warm firefly pixels in the painting
  float warmth = max(0.0, (col.r + col.g * 0.85) - col.b * 1.65);
  float fireflyPulse = 0.86 + 0.28 * sin(u_time * 2.4 + uv.x * 18.0 + uv.y * 12.0);
  col += vec3(0.28, 0.22, 0.04) * smoothstep(0.42, 0.95, warmth) * fireflyPulse;

  // 5. Deep midnight edge vignette blending cleanly into #050a0f
  float vigX = smoothstep(0.0, 0.06, v_uv.x) * smoothstep(1.0, 0.94, v_uv.x);
  float vigY = smoothstep(0.0, 0.10, v_uv.y) * smoothstep(1.0, 0.90, v_uv.y);
  float vig = 0.72 + 0.28 * vigX * vigY;
  vec3 voidColor = vec3(0.0196, 0.0392, 0.0588); // #050a0f
  col = mix(voidColor, col * 0.84, vig);

  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function NocturnalPondCanvas() {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const asciiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [webglReady, setWebglReady] = useState(true);

  // Layer 1: WebGL living pond landscape shader (with crisp static fallback)
  useEffect(() => {
    const canvas = glCanvasRef.current;
    if (!canvas) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const img = new Image();
    img.src = "/assets/pond-landscape.jpg";

    let rafId = 0;
    let gl: WebGLRenderingContext | null = null;
    let cleanupResize: (() => void) | null = null;
    let cancelled = false;

    // Guarantee fade-in even if image takes slightly longer or fails
    const safetyTimer = window.setTimeout(() => {
      if (!cancelled) setLoaded(true);
    }, 650);

    img.onload = () => {
      if (cancelled) return;
      gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
      if (!gl) {
        setWebglReady(false);
        setLoaded(true);
        return;
      }

      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) {
        setWebglReady(false);
        setLoaded(true);
        return;
      }

      const prog = gl.createProgram();
      if (!prog) {
        setWebglReady(false);
        setLoaded(true);
        return;
      }
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        setWebglReady(false);
        setLoaded(true);
        return;
      }
      gl.useProgram(prog);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
      );
      const posLoc = gl.getAttribLocation(prog, "a_pos");
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);

      const uTime = gl.getUniformLocation(prog, "u_time");
      const uRes = gl.getUniformLocation(prog, "u_res");
      const uImg = gl.getUniformLocation(prog, "u_img");

      const resize = () => {
        if (!gl) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const w = Math.floor(window.innerWidth * dpr);
        const h = Math.floor(window.innerHeight * dpr);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        gl.viewport(0, 0, w, h);
        gl.uniform2f(uRes, w, h);
        gl.uniform2f(uImg, img.naturalWidth || 1408, img.naturalHeight || 768);
      };

      resize();
      window.addEventListener("resize", resize);
      cleanupResize = () => window.removeEventListener("resize", resize);

      const start = performance.now();
      let revealed = false;

      const draw = (now: number) => {
        if (!gl || cancelled) return;
        gl.uniform1f(uTime, (now - start) * 0.001);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        if (!revealed) {
          revealed = true;
          window.requestAnimationFrame(() => {
            if (!cancelled) setLoaded(true);
          });
        }
        if (!reducedMotion) {
          rafId = window.requestAnimationFrame(draw);
        }
      };

      rafId = window.requestAnimationFrame(draw);
    };

    img.onerror = () => {
      if (!cancelled) {
        setWebglReady(false);
        setLoaded(true);
      }
    };

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
      window.cancelAnimationFrame(rafId);
      cleanupResize?.();
    };
  }, []);

  // Layer 2: Living directional ASCII strokes & glowing ASCII fireflies in the gutters
  useEffect(() => {
    const canvas = asciiCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const fireflyCount = width < 640 ? 10 : 28;
    const fireflies: Firefly[] = Array.from({ length: fireflyCount }, (_, i) => {
      const leftSide = i % 2 === 0;
      const gutter = Math.max(120, (width - 960) * 0.5 + 40);
      const x =
        width < 640
          ? Math.random() * width
          : leftSide
            ? Math.random() * gutter
            : width - Math.random() * gutter;
      return {
        x: Math.max(10, Math.min(width - 10, x)),
        y: height * (0.2 + Math.random() * 0.72),
        vx: (Math.random() - 0.5) * 0.22,
        vy: (Math.random() - 0.5) * 0.16 - 0.03,
        phase: Math.random() * Math.PI * 2,
        char: FIREFLY_CHARS[i % FIREFLY_CHARS.length],
        color: FIREFLY_COLORS[i % FIREFLY_COLORS.length],
        size: 11 + (i % 3) * 2,
      };
    });

    let rafId = 0;
    let lastFrame = 0;
    const frameInterval = 1000 / 24;

    const render = (now: number) => {
      if (!reducedMotion && now - lastFrame < frameInterval) {
        rafId = window.requestAnimationFrame(render);
        return;
      }
      lastFrame = now;
      const t = now * 0.001;
      const isMobile = width < 640;

      ctx.clearRect(0, 0, width, height);
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const centerX = width * 0.5;
      const sheetHalf = 480; // matches max-w-[960px]

      // 1. Directional living-ASCII water ripple strokes in the pond gutters
      if (!isMobile) {
        const cellW = 20;
        const cellH = 24;
        const cols = Math.ceil(width / cellW);
        const rows = Math.ceil(height / cellH);

        for (let r = Math.floor(rows * 0.48); r < rows; r++) {
          const y = r * cellH + cellH * 0.5;
          for (let c = 0; c < cols; c++) {
            const x = c * cellW + cellW * 0.5;
            if (Math.abs(x - centerX) < sheetHalf - 24) continue;

            const wave =
              Math.sin(c * 0.34 + t * 0.9 + r * 0.42) +
              Math.cos(r * 0.26 - t * 0.55 + c * 0.16);
            if (wave < 0.72) continue;

            const shimmer = (wave - 0.72) / 1.28;
            const glyph = WATER_GLYPHS[Math.abs(Math.floor(c * 3 + r * 5 + t * 0.9)) % WATER_GLYPHS.length];
            const angle = Math.sin(t * 0.8 + c * 0.25 + r * 0.2) * 0.18;

            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(angle);
            ctx.fillStyle =
              shimmer > 0.62
                ? `rgba(52, 211, 153, ${(0.12 + shimmer * 0.24).toFixed(3)})`
                : `rgba(125, 211, 252, ${(0.08 + shimmer * 0.18).toFixed(3)})`;
            ctx.fillText(glyph, 0, 0);
            ctx.restore();
          }
        }

        // 2. Directional swaying ASCII reed strokes framing outer margins
        const reedCols = [14, 28, 44, width - 44, width - 28, width - 14];
        for (let idx = 0; idx < reedCols.length; idx++) {
          const baseX = reedCols[idx];
          const swayAngle = Math.sin(t * 1.15 + idx * 1.1) * 0.22;
          const swayX = Math.sin(t * 1.15 + idx * 1.1) * 5.5;
          const stalks = 6 + (idx % 3);
          for (let s = 0; s < stalks; s++) {
            const frac = s / stalks;
            const rx = baseX + swayX * frac;
            const ry = height - 28 - s * 18;
            const ch = s === stalks - 1 ? "║" : swayX > 1.2 ? "/" : swayX < -1.2 ? "\\" : "|";
            ctx.save();
            ctx.translate(rx, ry);
            ctx.rotate(swayAngle * frac);
            ctx.fillStyle =
              s === stalks - 1
                ? "rgba(163, 230, 53, 0.34)"
                : "rgba(52, 211, 153, 0.24)";
            ctx.fillText(ch, 0, 0);
            ctx.restore();
          }
        }
      }

      // 3. Drifting & pulsing glowing ASCII fireflies
      for (const f of fireflies) {
        if (!reducedMotion) {
          f.x += f.vx + Math.sin(t * 0.72 + f.phase) * 0.18;
          f.y += f.vy + Math.cos(t * 0.56 + f.phase) * 0.13;
          if (f.x < -12) f.x = width + 12;
          if (f.x > width + 12) f.x = -12;
          if (f.y < height * 0.12) f.y = height * 0.92;
          if (f.y > height + 12) f.y = height * 0.2;
        }

        // Keep fireflies mostly visible in gutters on desktop
        const inSheet = !isMobile && Math.abs(f.x - centerX) < sheetHalf - 20;
        const glow = 0.28 + 0.72 * (0.5 + 0.5 * Math.sin(t * 2.3 + f.phase));

        ctx.save();
        ctx.font = `${f.size}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.shadowColor = f.color;
        ctx.shadowBlur = 12 * glow;
        ctx.globalAlpha = (inSheet ? 0.25 : isMobile ? 0.6 : 0.92) * glow;
        ctx.fillStyle = f.color;
        ctx.fillText(f.char, f.x, f.y);
        ctx.restore();
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden bg-[#050a0f]"
    >
      {/* Fade-in container transitioning smoothly from solid #050a0f pond void */}
      <div
        className={`relative h-full w-full transition-opacity duration-[1200ms] ease-out ${
          loaded ? "opacity-100" : "opacity-0"
        }`}
      >
        {webglReady ? (
          <canvas
            ref={glCanvasRef}
            className="h-full w-full object-cover pixelated"
          />
        ) : (
          <img
            src="/assets/pond-landscape.jpg"
            alt=""
            className="h-full w-full object-cover opacity-85 pixelated"
          />
        )}

        {/* Living directional ASCII ripples, swaying reeds & pulsing fireflies */}
        <canvas
          ref={asciiCanvasRef}
          className="fixed inset-0 h-full w-full"
        />
      </div>
    </div>
  );
}
