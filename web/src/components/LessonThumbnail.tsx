"use client";

interface LessonThumbnailProps {
  slug: string;
  title: string;
}

/**
 * Clean 16:9 calm visual thumbnail representing each Marimo lesson's interactive
 * graphic (replaces raw code/formula boxes on lesson cards). Zero yellow.
 */
export function LessonThumbnail({ slug, title }: LessonThumbnailProps) {
  if (slug === "attention-sqrt-dk") {
    return (
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded border border-[#232830] bg-[#0b0d10]">
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-label={title}>
          <defs>
            <linearGradient id="att-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#34d399" stopOpacity="0.0" />
            </linearGradient>
          </defs>
          {/* Subtle grid */}
          <line x1="24" y1="145" x2="296" y2="145" stroke="#232830" strokeWidth="1" />
          <line x1="24" y1="95" x2="296" y2="95" stroke="#1b1f26" strokeDasharray="3 3" />
          <line x1="24" y1="45" x2="296" y2="45" stroke="#1b1f26" strokeDasharray="3 3" />
          {/* Unscaled saturated spike (muted grey) */}
          <path
            d="M28 144 C 100 144, 140 142, 160 28 C 180 142, 220 144, 292 144"
            fill="none"
            stroke="#525a66"
            strokeWidth="1.75"
            strokeDasharray="4 3"
          />
          {/* Scaled healthy bell curve (calm emerald) */}
          <path
            d="M28 144 C 82 140, 118 60, 160 56 C 202 60, 238 140, 292 144 Z"
            fill="url(#att-grad)"
          />
          <path
            d="M28 144 C 82 140, 118 60, 160 56 C 202 60, 238 140, 292 144"
            fill="none"
            stroke="#34d399"
            strokeWidth="2.2"
          />
          {/* Interactive slider preview at bottom */}
          <line x1="48" y1="162" x2="272" y2="162" stroke="#232830" strokeWidth="3" strokeLinecap="round" />
          <line x1="48" y1="162" x2="176" y2="162" stroke="#34d399" strokeWidth="3" strokeLinecap="round" />
          <circle cx="176" cy="162" r="5" fill="#fafafa" />
        </svg>
      </div>
    );
  }

  if (slug === "postgres-rls-mvcc") {
    return (
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded border border-[#232830] bg-[#0b0d10]">
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-label={title}>
          {/* 3D isometric stacked snapshot layers */}
          {/* Bottom layer (v1 committed) */}
          <polygon
            points="160,104 252,130 160,156 68,130"
            fill="#14171c"
            stroke="#34d399"
            strokeWidth="1.5"
          />
          {/* Middle layer (v2 open tx) */}
          <polygon
            points="160,68 252,94 160,120 68,94"
            fill="#181c22"
            stroke="#525a66"
            strokeWidth="1.4"
            strokeDasharray="4 3"
          />
          {/* Top layer (RLS filter plane) */}
          <polygon
            points="160,32 252,58 160,84 68,58"
            fill="#132620"
            fillOpacity="0.72"
            stroke="#34d399"
            strokeWidth="1.5"
          />
          {/* Connector ticks */}
          <line x1="160" y1="84" x2="160" y2="104" stroke="#34d399" strokeOpacity="0.45" />
          <circle cx="160" cy="58" r="3.5" fill="#34d399" />
          <circle cx="160" cy="130" r="3.5" fill="#fafafa" />
        </svg>
      </div>
    );
  }

  if (slug === "gimbal-lock-quaternions") {
    return (
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded border border-[#232830] bg-[#0b0d10]">
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-label={title}>
          {/* Nested 3D gimbal rings */}
          <ellipse cx="160" cy="90" rx="74" ry="64" fill="none" stroke="#363d48" strokeWidth="1.8" />
          <ellipse
            cx="160"
            cy="90"
            rx="56"
            ry="44"
            transform="rotate(-24 160 90)"
            fill="none"
            stroke="#6e7681"
            strokeWidth="1.8"
          />
          <ellipse
            cx="160"
            cy="90"
            rx="40"
            ry="20"
            transform="rotate(18 160 90)"
            fill="none"
            stroke="#34d399"
            strokeWidth="2.2"
          />
          {/* Axis line & center sphere */}
          <line x1="160" y1="22" x2="160" y2="158" stroke="#232830" strokeDasharray="3 3" />
          <line x1="80" y1="90" x2="240" y2="90" stroke="#232830" strokeDasharray="3 3" />
          <circle cx="160" cy="90" r="6" fill="#34d399" />
          <circle cx="160" cy="90" r="2.5" fill="#0b0d10" />
        </svg>
      </div>
    );
  }

  if (slug === "pid-controllers") {
    return (
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded border border-[#232830] bg-[#0b0d10]">
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-label={title}>
          {/* Setpoint target line */}
          <line x1="24" y1="68" x2="296" y2="68" stroke="#363d48" strokeDasharray="4 4" strokeWidth="1.2" />
          {/* Oscillating underdamped response (grey) */}
          <path
            d="M24 148 Q 62 18, 96 98 T 168 52 T 236 78 T 296 66"
            fill="none"
            stroke="#525a66"
            strokeWidth="1.6"
            strokeDasharray="3 3"
          />
          {/* Smooth damped PID response (emerald) */}
          <path
            d="M24 148 C 68 142, 82 58, 128 64 C 160 68, 210 68, 296 68"
            fill="none"
            stroke="#34d399"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="128" cy="64" r="4" fill="#fafafa" />
        </svg>
      </div>
    );
  }

  if (slug === "meet-marimowiz") {
    return (
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded border border-[#232830] bg-[#0b0d10]">
        <svg viewBox="0 0 320 180" className="h-full w-full" aria-label={title}>
          {/* Retention bars + wave visual */}
          <rect x="34" y="42" width="252" height="14" rx="3" fill="#14171c" />
          <rect x="34" y="42" width="94" height="14" rx="3" fill="#525a66" />
          <rect x="34" y="68" width="252" height="14" rx="3" fill="#14171c" />
          <rect x="34" y="68" width="212" height="14" rx="3" fill="#34d399" />
          <path
            d="M34 132 Q 74 102, 114 132 T 194 132 T 274 132"
            fill="none"
            stroke="#34d399"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="194" cy="132" r="4" fill="#fafafa" />
        </svg>
      </div>
    );
  }

  // Generic clean interactive thumbnail for newly published community lessons
  return (
    <div className="relative aspect-[16/9] w-full overflow-hidden rounded border border-[#232830] bg-[#0b0d10]">
      <svg viewBox="0 0 320 180" className="h-full w-full" aria-label={title}>
        <line x1="28" y1="138" x2="292" y2="138" stroke="#232830" />
        <line x1="28" y1="90" x2="292" y2="90" stroke="#1b1f26" strokeDasharray="3 3" />
        <line x1="28" y1="42" x2="292" y2="42" stroke="#1b1f26" strokeDasharray="3 3" />
        <path
          d="M28 134 C 84 128, 112 52, 168 72 C 216 90, 242 46, 292 48"
          fill="none"
          stroke="#34d399"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="168" cy="72" r="4.5" fill="#fafafa" />
        <circle cx="292" cy="48" r="4.5" fill="#34d399" />
      </svg>
    </div>
  );
}
