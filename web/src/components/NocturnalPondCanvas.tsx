"use client";

import { useEffect, useRef } from "react";

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
  char: string;
  color: string;
  size: number;
}

interface Lilypad {
  side: "left" | "right";
  offsetX: number;
  yFrac: number;
  radius: number;
  hasLotus: boolean;
  phase: number;
}

const RIPPLE_CHARS = ["~", "≈", "·", "°", "˜", "·", " ", " ", "~", "·"];
const FIREFLY_CHARS = ["✦", "*", "✧", "·"];
const FIREFLY_COLORS = ["#fbbf24", "#fde68a", "#a3e635"];

export function NocturnalPondCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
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

    // Deterministic-feeling fireflies distributed mainly in pond gutters & top/bottom edges
    const fireflyCount = width < 640 ? 12 : 34;
    const fireflies: Firefly[] = Array.from({ length: fireflyCount }, (_, i) => {
      const sideBias = i % 2 === 0;
      const x =
        width < 640
          ? Math.random() * width
          : sideBias
            ? Math.random() * Math.max(140, (width - 960) * 0.65 + 90)
            : width - Math.random() * Math.max(140, (width - 960) * 0.65 + 90);
      return {
        x: Math.max(10, Math.min(width - 10, x)),
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.24,
        vy: (Math.random() - 0.5) * 0.18 - 0.04,
        phase: Math.random() * Math.PI * 2,
        speed: 0.015 + Math.random() * 0.02,
        char: FIREFLY_CHARS[i % FIREFLY_CHARS.length],
        color: FIREFLY_COLORS[i % FIREFLY_COLORS.length],
        size: 11 + (i % 3) * 2,
      };
    });

    const lilypads: Lilypad[] = [
      { side: "left", offsetX: 54, yFrac: 0.22, radius: 4, hasLotus: true, phase: 0.3 },
      { side: "left", offsetX: 110, yFrac: 0.54, radius: 3, hasLotus: false, phase: 1.7 },
      { side: "left", offsetX: 66, yFrac: 0.8, radius: 4, hasLotus: true, phase: 3.1 },
      { side: "right", offsetX: 58, yFrac: 0.28, radius: 4, hasLotus: true, phase: 2.1 },
      { side: "right", offsetX: 118, yFrac: 0.62, radius: 3, hasLotus: false, phase: 0.9 },
      { side: "right", offsetX: 72, yFrac: 0.84, radius: 4, hasLotus: true, phase: 4.2 },
    ];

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

      // 1. Deep nocturnal pond gradient backdrop
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, "#050a0f");
      grad.addColorStop(0.5, "#071018");
      grad.addColorStop(1, "#08131b");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Subtle moonlight sheen near upper center
      const moonGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.08,
        10,
        width * 0.5,
        height * 0.14,
        Math.max(width * 0.45, 360)
      );
      moonGrad.addColorStop(0, "rgba(45, 212, 191, 0.07)");
      moonGrad.addColorStop(0.55, "rgba(99, 102, 241, 0.035)");
      moonGrad.addColorStop(1, "rgba(5, 10, 15, 0)");
      ctx.fillStyle = moonGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Layered monospace ASCII water ripples
      const cellW = isMobile ? 22 : 16;
      const cellH = isMobile ? 26 : 22;
      const cols = Math.ceil(width / cellW);
      const rows = Math.ceil(height / cellH);
      const sheetHalf = 512; // matches max-w-5xl (1024px)
      const centerX = width * 0.5;

      ctx.font = `${isMobile ? 11 : 12}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (let r = 0; r < rows; r++) {
        const y = r * cellH + cellH * 0.5;
        for (let c = 0; c < cols; c++) {
          const x = c * cellW + cellW * 0.5;

          // Keep center behind sheet light to save draw calls while leaving subtle bleed
          if (!isMobile && Math.abs(x - centerX) < sheetHalf - 28 && (r + c) % 3 !== 0) {
            continue;
          }

          const wave =
            Math.sin(c * 0.32 + t * 0.85 + r * 0.45) +
            Math.cos(r * 0.25 - t * 0.5 + c * 0.14);
          if (wave < 0.35) continue;

          const charIdx = Math.abs(Math.floor(c * 3 + r * 7 + t * 1.1)) % RIPPLE_CHARS.length;
          const ch = RIPPLE_CHARS[charIdx];
          if (ch === " ") continue;

          const shimmer = (wave - 0.35) / 1.65;
          const alpha = isMobile ? 0.1 + shimmer * 0.14 : 0.14 + shimmer * 0.26;
          ctx.fillStyle =
            shimmer > 0.65
              ? `rgba(45, 212, 191, ${alpha.toFixed(3)})`
              : `rgba(56, 114, 145, ${alpha.toFixed(3)})`;
          ctx.fillText(ch, x, y);
        }
      }

      // 3. Desktop pond gutters: shaded ASCII lilypads + lotus buds + shoreline reeds
      if (!isMobile && width >= 920) {
        const gutterW = Math.max(0, (width - 1024) * 0.5);
        const padBaseInset = Math.min(gutterW * 0.55, 130);

        for (const pad of lilypads) {
          const bobY = Math.sin(t * 0.9 + pad.phase) * 3.5;
          const bobX = Math.cos(t * 0.6 + pad.phase) * 2;
          const px =
            pad.side === "left"
              ? Math.min(pad.offsetX, Math.max(36, padBaseInset)) + bobX
              : width - Math.min(pad.offsetX, Math.max(36, padBaseInset)) + bobX;
          const py = height * pad.yFrac + bobY;

          // Shaded ASCII lilypad rings
          const R = pad.radius;
          for (let dy = -R; dy <= R; dy++) {
            for (let dx = -R * 1.4; dx <= R * 1.4; dx += 1) {
              const dist = Math.hypot(dx / 1.45, dy);
              if (dist > R) continue;
              // Classic lilypad notch
              if (dx > 0 && Math.abs(dy) <= 0.6) continue;

              const glyph = dist > R - 0.85 ? "·" : dist > R * 0.5 ? "o" : "@";
              const shade =
                dist > R - 0.85
                  ? "rgba(52, 211, 153, 0.28)"
                  : dist > R * 0.5
                    ? "rgba(20, 83, 65, 0.68)"
                    : "rgba(16, 110, 82, 0.58)";
              ctx.fillStyle = shade;
              ctx.fillText(glyph, px + dx * 9, py + dy * 10);
            }
          }

          // Glowing lotus bud perched on selected lilypads
          if (pad.hasLotus) {
            const pulse = 0.65 + 0.35 * Math.sin(t * 1.5 + pad.phase);
            ctx.save();
            ctx.shadowColor = "rgba(244, 114, 182, 0.45)";
            ctx.shadowBlur = 8;
            ctx.fillStyle = `rgba(249, 168, 212, ${(0.55 * pulse).toFixed(3)})`;
            ctx.fillText("✿", px - 4, py - 4);
            ctx.fillStyle = `rgba(253, 230, 138, ${(0.75 * pulse).toFixed(3)})`;
            ctx.fillText("·", px - 4, py - 4);
            ctx.restore();
          }
        }

        // Shoreline reeds along extreme left & right edges
        const reedPositions = [0.06, 0.14, 0.38, 0.44, 0.72, 0.91];
        for (const side of ["left", "right"] as const) {
          for (let idx = 0; idx < reedPositions.length; idx++) {
            const baseY = height * reedPositions[idx];
            const baseX = side === "left" ? 14 + (idx % 3) * 10 : width - 14 - (idx % 3) * 10;
            const sway = Math.sin(t * 1.1 + idx * 1.4) * 4;
            const stalks = 4 + (idx % 3);
            for (let s = 0; s < stalks; s++) {
              const frac = s / stalks;
              const rx = baseX + sway * frac;
              const ry = baseY - s * 13;
              const glyph = s === stalks - 1 ? "║" : sway > 0.8 ? "/" : sway < -0.8 ? "\\" : "|";
              ctx.fillStyle =
                s === stalks - 1
                  ? "rgba(134, 239, 172, 0.32)"
                  : "rgba(30, 79, 68, 0.55)";
              ctx.fillText(glyph, rx, ry);
            }
          }
        }
      }

      // 4. Drifting & pulsing ASCII fireflies
      for (const f of fireflies) {
        if (!reducedMotion) {
          f.x += f.vx + Math.sin(t * 0.7 + f.phase) * 0.16;
          f.y += f.vy + Math.cos(t * 0.55 + f.phase) * 0.12;
          if (f.x < -12) f.x = width + 12;
          if (f.x > width + 12) f.x = -12;
          if (f.y < -12) f.y = height + 12;
          if (f.y > height + 12) f.y = -12;
        }

        const glow = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 2.2 + f.phase));
        ctx.save();
        ctx.font = `${f.size}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.shadowColor = f.color;
        ctx.shadowBlur = 10 * glow;
        ctx.globalAlpha = isMobile ? glow * 0.65 : glow * 0.92;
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
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none"
    />
  );
}
