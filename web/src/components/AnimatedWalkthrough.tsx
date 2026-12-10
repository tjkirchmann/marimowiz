"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Captions,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
} from "lucide-react";

interface AnimatedWalkthroughProps {
  videoSrc?: string | null;
}

const BEATS = [
  {
    id: 0,
    step: "01",
    label: "Socratic Queue",
    tagline: "Blocking intuition check before any code is generated — trash or undo any question.",
  },
  {
    id: 1,
    step: "02",
    label: "Interactive Marimo",
    tagline: "Zero boilerplate Python cells with live reactive widgets & 3D isometric visuals.",
  },
  {
    id: 2,
    step: "03",
    label: "Scrubbable Voiceover",
    tagline: "ElevenLabs narration + CC + deterministic slider choreography synced to the millisecond.",
  },
  {
    id: 3,
    step: "04",
    label: "Human-Gated Publish",
    tagline: "Explicit Confirm & Publish strips every private answer before uploading WASM.",
  },
];

export function AnimatedWalkthrough({ videoSrc }: AnimatedWalkthroughProps) {
  const [activeBeat, setActiveBeat] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (videoSrc || !isPlaying) return;
    const interval = window.setInterval(() => {
      setTick((prev) => {
        const next = prev + 1;
        if (next >= 20) {
          setActiveBeat((b) => (b + 1) % BEATS.length);
          return 0;
        }
        return next;
      });
    }, 220);
    return () => window.clearInterval(interval);
  }, [isPlaying, videoSrc]);

  if (videoSrc) {
    return (
      <div className="overflow-hidden rounded-xl border border-[#1e2d3b] bg-[#111a23]">
        <video
          src={videoSrc}
          controls
          autoPlay
          muted
          loop
          playsInline
          className="aspect-video w-full bg-[#050a0f] object-cover"
        />
      </div>
    );
  }

  const beatProgress = (tick / 20) * 100;
  const beat = BEATS[activeBeat];

  return (
    <div className="overflow-hidden rounded-xl border border-[#1e2d3b] bg-[#111a23]">
      {/* Step Tabs Header */}
      <div className="grid grid-cols-2 border-b border-[#1e2d3b] bg-[#0b1117]/80 sm:grid-cols-4">
        {BEATS.map((item) => {
          const isActive = item.id === activeBeat;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveBeat(item.id);
                setTick(0);
              }}
              className={`relative flex items-center gap-2 border-r border-[#1e2d3b] px-3 py-2.5 text-left transition-colors last:border-r-0 ${
                isActive
                  ? "bg-[#111a23] text-[#edf4f7]"
                  : "text-[#869eb0] hover:bg-[#111a23]/50 hover:text-[#edf4f7]"
              }`}
            >
              <span
                className={`font-mono text-[10px] font-semibold ${
                  isActive ? "text-[#34d399]" : "text-[#869eb0]/70"
                }`}
              >
                {item.step}
              </span>
              <span className="truncate text-xs font-medium">{item.label}</span>
              {isActive && (
                <span
                  className="absolute bottom-0 left-0 h-[2px] bg-[#34d399] transition-all duration-200"
                  style={{ width: `${beatProgress}%` }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Animated Stage */}
      <div className="relative min-h-[255px] bg-[#080f16] p-4 sm:p-6">
        {/* Beat 1: Blocking Socratic Queue w/ trash & undo */}
        {activeBeat === 0 && (
          <div className="grid gap-4 sm:grid-cols-[150px_1fr]">
            <div className="space-y-1.5 rounded-lg border border-[#1e2d3b] bg-[#0b1117] p-2.5 font-mono text-[11px]">
              <div className="mb-2 flex items-center justify-between text-[10px] text-[#869eb0]">
                <span>QUEUE · R1</span>
                <span className="text-[#34d399]">BLOCKING</span>
              </div>
              <div className="flex items-center justify-between rounded bg-[#111a23] px-2 py-1.5 text-[#34d399]">
                <span>✓ Q1 Snapshot</span>
              </div>
              <div className="flex items-center justify-between rounded border border-[#34d399]/50 bg-[#34d399]/10 px-2 py-1.5 text-[#edf4f7]">
                <span>● Q2 Variance</span>
                <Trash2 className="h-3 w-3 text-[#869eb0]" />
              </div>
              <div
                className={`flex items-center justify-between rounded px-2 py-1.5 transition-all ${
                  tick > 10
                    ? "border border-dashed border-[#fbbf24]/40 bg-[#fbbf24]/5 text-[#fde68a]"
                    : "text-[#869eb0]"
                }`}
              >
                <span>{tick > 10 ? "↺ Q3 Trashed" : "○ Q3 Softmax"}</span>
                {tick > 10 && <RotateCcw className="h-3 w-3 text-[#fbbf24]" />}
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-lg border border-[#1e2d3b] bg-[#0b1117] p-4">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#34d399]">
                    Socratic Intuition Check · Private Local Only
                  </span>
                  <span className="rounded bg-[#111a23] px-2 py-0.5 font-mono text-[10px] text-[#869eb0]">
                    ~/.marimowiz/sessions/
                  </span>
                </div>
                <p className="mt-2.5 text-sm font-medium text-[#edf4f7]">
                  If you double vector dimension <code className="text-[#34d399]">d_k</code>, what
                  happens to the variance of <code className="text-[#34d399]">q · k</code>?
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {["Stays constant (1)", "Doubles linearly (d_k)", "Quadruples (d_k²)"].map(
                    (opt, idx) => (
                      <div
                        key={opt}
                        className={`rounded-md border px-2.5 py-2 text-xs transition-colors ${
                          idx === 1 && tick >= 6
                            ? "border-[#34d399] bg-[#34d399]/15 text-[#edf4f7]"
                            : "border-[#1e2d3b] bg-[#111a23] text-[#869eb0]"
                        }`}
                      >
                        {opt}
                      </div>
                    )
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#1e2d3b] pt-2.5 font-mono text-[11px]">
                <span className="text-[#869eb0]">
                  {tick > 10
                    ? "Removed Q3 — [Undo] available for 4s"
                    : "Agent waits via 10s MCP progress heartbeat..."}
                </span>
                <span className="rounded border border-[#34d399]/40 bg-[#34d399]/15 px-2.5 py-1 text-[#34d399]">
                  Submit Answers →
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Beat 2: Interactive Marimo Visuals */}
        {activeBeat === 1 && (
          <div className="rounded-lg border border-[#1e2d3b] bg-[#0b1117] p-4">
            <div className="mb-3 flex items-center justify-between border-b border-[#1e2d3b] pb-2 font-mono text-[11px]">
              <span className="text-[#edf4f7]">
                <span className="text-[#34d399]">●</span> attention-sqrt-dk/notebook.py{" "}
                <span className="text-[#869eb0]">(100% pure Marimo cells)</span>
              </span>
              <span className="rounded border border-[#1e2d3b] bg-[#111a23] px-2 py-0.5 text-[10px] text-[#869eb0]">
                ↗ Open Marimo
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-3">
                <div className="rounded-md border border-[#1e2d3b] bg-[#111a23] p-3">
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className="flex items-center gap-1.5 text-[#869eb0]">
                      <Sliders className="h-3.5 w-3.5 text-[#34d399]" />
                      d_k dimension
                    </span>
                    <span className="text-[#34d399]">{tick < 10 ? 64 : 512}</span>
                  </div>
                  <div className="mt-2 h-2 w-full rounded-full bg-[#0b1117]">
                    <div
                      className="h-2 rounded-full bg-[#34d399] transition-all duration-300"
                      style={{ width: tick < 10 ? "22%" : "94%" }}
                    />
                  </div>
                </div>
                <pre className="overflow-x-auto rounded-md border border-[#1e2d3b] bg-[#080f16] p-2.5 font-mono text-[11px] leading-relaxed text-[#869eb0]">
                  <code>{`@app.cell\ndef _(dk, np):\n    logits = (K @ q) / np.sqrt(dk.value)\n    return (softmax(logits),)`}</code>
                </pre>
              </div>

              {/* Reactive Softmax bar distribution */}
              <div className="flex flex-col justify-between rounded-md border border-[#1e2d3b] bg-[#111a23] p-3">
                <div className="flex items-center justify-between font-mono text-[10px] text-[#869eb0]">
                  <span>SOFTMAX DISTRIBUTION</span>
                  <span className={tick < 10 ? "text-[#34d399]" : "text-[#fbbf24]"}>
                    {tick < 10 ? "Scaled · Healthy Grad" : "Unscaled · Saturated!"}
                  </span>
                </div>
                <div className="mt-3 flex h-28 items-end justify-between gap-2 px-1">
                  {(tick < 10
                    ? [24, 38, 62, 44, 30, 52, 28, 36]
                    : [4, 5, 96, 3, 4, 6, 3, 4]
                  ).map((h, i) => (
                    <div key={i} className="flex flex-1 flex-col items-center gap-1">
                      <div
                        className={`w-full rounded-t transition-all duration-300 ${
                          tick < 10
                            ? "bg-[#34d399]/75"
                            : i === 2
                              ? "bg-[#fbbf24]"
                              : "bg-[#6366f1]/40"
                        }`}
                        style={{ height: `${h}%` }}
                      />
                      <span className="font-mono text-[9px] text-[#869eb0]">k{i + 1}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Beat 3: Scrubbable ElevenLabs Voiceover + CC + Slider Choreography */}
        {activeBeat === 2 && (
          <div className="flex flex-col justify-between gap-4 rounded-lg border border-[#1e2d3b] bg-[#0b1117] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-xs">
                <span className="rounded border border-[#6366f1]/50 bg-[#6366f1]/15 px-2 py-0.5 text-[10px] text-[#a5b4fc]">
                  director-bridge
                </span>
                <span className="text-[#869eb0]">
                  applyState(t) →{" "}
                  <span className="text-[#34d399]">
                    slide={tick < 10 ? 2 : 3}, #dk-slider={tick < 10 ? 64 : 512}
                  </span>
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded border border-[#34d399]/40 bg-[#34d399]/10 px-2 py-0.5 font-mono text-[10px] text-[#34d399]">
                <Captions className="h-3 w-3" /> CC ON
              </span>
            </div>

            {/* Caption Pill */}
            <div className="mx-auto max-w-xl rounded-lg border border-[#2dd4bf]/30 bg-[#111a23] px-4 py-3 text-center text-xs leading-relaxed text-[#edf4f7] shadow-lg sm:text-sm">
              {tick < 10
                ? "“Notice how at d_k = 64, unscaled logits stay tame — now watch what happens as we drag d_k up to 512...”"
                : "“Softmax collapses onto a single one-hot spike and its Jacobian vanishes. Dividing by sqrt(d_k) restores variance = 1.”"}
            </div>

            {/* Deterministic Scrubber with Cue Ticks */}
            <div className="space-y-1.5">
              <div className="relative h-2.5 w-full rounded-full bg-[#111a23]">
                {[12, 34, 58, 82].map((pos) => (
                  <span
                    key={pos}
                    className="absolute top-0 h-2.5 w-0.5 bg-[#fbbf24]/80"
                    style={{ left: `${pos}%` }}
                  />
                ))}
                <div
                  className="h-2.5 rounded-full bg-[#34d399] transition-all duration-200"
                  style={{ width: `${Math.min(98, 12 + beatProgress * 0.84)}%` }}
                />
              </div>
              <div className="flex justify-between font-mono text-[10px] text-[#869eb0]">
                <span>0:{String(Math.floor(10 + (tick / 20) * 32)).padStart(2, "0")} / 0:45</span>
                <span>Cue ticks: slide · highlight · set_value · click</span>
              </div>
            </div>
          </div>
        )}

        {/* Beat 4: Human-Gated Confirm & Publish */}
        {activeBeat === 3 && (
          <div className="mx-auto max-w-lg rounded-lg border border-[#1e2d3b] bg-[#0b1117] p-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#1e2d3b] pb-2.5">
              <span className="font-mono text-xs font-semibold text-[#edf4f7]">
                Confirm &amp; Publish to MarimoWiz Hub
              </span>
              <span className="inline-flex items-center gap-1 rounded border border-[#34d399]/40 bg-[#34d399]/10 px-2 py-0.5 font-mono text-[10px] text-[#34d399]">
                <CheckCircle2 className="h-3 w-3" /> WASM Ready
              </span>
            </div>

            <div className="mt-3 space-y-2.5 text-xs">
              <div className="flex justify-between font-mono text-[11px]">
                <span className="text-[#869eb0]">Lesson Slug</span>
                <span className="text-[#edf4f7]">attention-sqrt-dk</span>
              </div>
              <div className="flex justify-between font-mono text-[11px]">
                <span className="text-[#869eb0]">Pure Python Check</span>
                <span className="text-[#34d399]">✓ Zero framework boilerplate</span>
              </div>
              <div className="flex items-start gap-2 rounded-md border border-[#34d399]/40 bg-[#34d399]/10 p-2.5 text-[11px] text-[#a7f3d0]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#34d399]" />
                <span>
                  3 sanitized Socratic questions included · Your personal answers stay private in{" "}
                  <code className="font-mono">~/.marimowiz/sessions/</code>
                </span>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <span className="rounded-md border border-[#1e2d3b] px-3 py-1.5 font-mono text-xs text-[#869eb0]">
                Cancel
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs font-semibold transition-all ${
                  tick > 10
                    ? "border-[#34d399] bg-[#34d399] text-[#050a0f]"
                    : "border-[#34d399]/60 bg-[#34d399]/20 text-[#34d399]"
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                {tick > 10 ? "Published!" : "Confirm & Publish"}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Footer Bar: Caption + Play/Pause control */}
      <div className="flex items-center justify-between gap-3 border-t border-[#1e2d3b] bg-[#0b1117]/90 px-4 py-2.5">
        <p className="text-xs text-[#869eb0]">{beat.tagline}</p>
        <button
          type="button"
          onClick={() => setIsPlaying((p) => !p)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[#1e2d3b] bg-[#111a23] px-2.5 py-1 font-mono text-[11px] text-[#edf4f7] hover:border-[#34d399]/60"
        >
          {isPlaying ? <Pause className="h-3 w-3 text-[#34d399]" /> : <Play className="h-3 w-3 text-[#34d399]" />}
          {isPlaying ? "Pause" : "Play"}
        </button>
      </div>
    </div>
  );
}
