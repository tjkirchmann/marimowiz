"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Captions,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  Volume2,
} from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { FrogWizardIcon } from "@/components/FrogWizardIcon";
import {
  HOME_TUTORIAL_AUDIO_URL,
  HOME_TUTORIAL_CAPTIONS,
  HOME_TUTORIAL_CUES,
  HOME_TUTORIAL_DURATION_MS,
} from "@/data/home-tutorial";

interface HomeSocraticDeckProps {
  repoSlug: string;
}

interface WarmupQuestion {
  id: string;
  prompt: string;
  options: string[];
}

const WARMUP_QUESTIONS: WarmupQuestion[] = [
  {
    id: "q1",
    prompt: "When you ask an AI to explain something tricky, what usually happens?",
    options: [
      "I skim a huge wall of text and forget it tomorrow",
      "I wish I could poke a live picture or slider to see how it works",
      "It jumps straight into technical jargon I didn't ask for",
    ],
  },
  {
    id: "q2",
    prompt: "How do you want to try MarimoWiz first?",
    options: [
      "Play through the 60-second interactive slides right here",
      "Give me the 1-paste prompt to install it inside my AI assistant",
    ],
  },
];

const SLIDE_TABS = [
  { index: 0, label: "1. The Problem", atMs: 0 },
  { index: 1, label: "2. The Fix", atMs: 8200 },
  { index: 2, label: "3. Playable Slides", atMs: 17000 },
  { index: 3, label: "4. Privacy", atMs: 26500 },
  { index: 4, label: "5. Try It", atMs: 34500 },
  { index: 5, label: "6. Sources", atMs: 42500 },
];

const PRIMARY_SOURCES = [
  {
    title: "Active learning increases student performance across STEM",
    author: "Freeman et al. (2014) · PNAS",
    url: "https://www.pnas.org/doi/10.1073/pnas.1319030111",
    note: "Analysis of 225 studies showing hands-on learning dramatically beats passive reading.",
  },
  {
    title: "Marimo Interactive Notebooks & Slides",
    author: "Marimo Documentation",
    url: "https://docs.marimo.io",
    note: "Every MarimoWiz lesson is a clean, playable Marimo slideshow you can edit anytime.",
  },
  {
    title: "The Thinker's Guide to Socratic Questioning",
    author: "Paul & Elder (2006)",
    url: "https://www.criticalthinking.org",
    note: "Why two quick check-in questions before a lesson make ideas click faster.",
  },
];

function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function HomeSocraticDeck({ repoSlug }: HomeSocraticDeckProps) {
  // Warm-up state (optional quick Socratic check-in before or alongside slides)
  const [view, setView] = useState<"warmup" | "slides">("slides");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [skipped, setSkipped] = useState<Record<string, boolean>>({});
  const [undoItem, setUndoItem] = useState<string | null>(null);

  // Playback & deterministic scrub state
  const [isPlaying, setIsPlaying] = useState(false);
  const [timeMs, setTimeMs] = useState(0);
  const [ccOn, setCcOn] = useState(true);
  const [showVoiceHelp, setShowVoiceHelp] = useState(false);

  // Live interactive widgets inside the Marimo slides (user can drag freely, AND cues animate them!)
  const [wordsCount, setWordsCount] = useState(900);
  const [handsOnEnabled, setHandsOnEnabled] = useState(true);
  const [demoSlider, setDemoSlider] = useState(42);
  const [sliderHighlighted, setSliderHighlighted] = useState(false);
  const [privacyView, setPrivacyView] = useState<"local" | "shared">("local");
  const [slide2Choice, setSlide2Choice] = useState<string>("Try a slider");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastAppliedCueRef = useRef<number>(-1);
  const undoTimerRef = useRef<number | null>(null);

  const installCmd = `curl -fsSL https://raw.githubusercontent.com/${repoSlug}/main/install.sh | bash`;
  const agentInstallPrompt = `Please install MarimoWiz for me by running:\n${installCmd}\nThen connect the marimowiz tool, open the "meet-marimowiz" tutorial lesson, and walk me through it interactively right here in our chat.`;

  // Derive active slide index from timeMs
  const activeSlide = useMemo(() => {
    let slide = 0;
    for (const cue of HOME_TUTORIAL_CUES) {
      if (cue.at_ms <= timeMs && cue.type === "slide") {
        slide = Number(cue.target) || 0;
      }
    }
    return slide;
  }, [timeMs]);

  // Derive active closed caption from timeMs
  const activeCaption = useMemo(() => {
    return (
      HOME_TUTORIAL_CAPTIONS.find((c) => timeMs >= c.start_ms && timeMs <= c.end_ms)?.text ??
      null
    );
  }, [timeMs]);

  // Apply timed widget cues deterministically during playback
  useEffect(() => {
    if (!isPlaying) return;
    HOME_TUTORIAL_CUES.forEach((cue, idx) => {
      if (cue.type === "set_value" && timeMs >= cue.at_ms && lastAppliedCueRef.current < idx) {
        lastAppliedCueRef.current = idx;
        if (cue.target === "#words-slider" && typeof cue.value === "number") {
          setWordsCount(cue.value);
        }
        if (cue.target === "#demo-slider" && typeof cue.value === "number") {
          setDemoSlider(cue.value);
          setSliderHighlighted(true);
          window.setTimeout(() => setSliderHighlighted(false), 1800);
        }
      }
    });
  }, [isPlaying, timeMs]);

  // Virtual clock (or <audio> sync when HOME_TUTORIAL_AUDIO_URL is provided)
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = now - lastNow;
      lastNow = now;

      if (audioRef.current && HOME_TUTORIAL_AUDIO_URL) {
        setTimeMs(Math.round(audioRef.current.currentTime * 1000));
        if (audioRef.current.ended) {
          setIsPlaying(false);
          return;
        }
      } else {
        setTimeMs((prev) => {
          const next = prev + dt;
          if (next >= HOME_TUTORIAL_DURATION_MS) {
            setIsPlaying(false);
            return HOME_TUTORIAL_DURATION_MS;
          }
          return next;
        });
      }
      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [isPlaying]);

  const seekTo = (nextMs: number) => {
    const clamped = Math.max(0, Math.min(HOME_TUTORIAL_DURATION_MS, nextMs));
    setTimeMs(clamped);
    // Reset widget cue tracker so scrubbing back replays cues cleanly
    let lastIdx = -1;
    HOME_TUTORIAL_CUES.forEach((cue, idx) => {
      if (cue.at_ms <= clamped) lastIdx = idx;
    });
    lastAppliedCueRef.current = lastIdx;
    if (audioRef.current && HOME_TUTORIAL_AUDIO_URL) {
      audioRef.current.currentTime = clamped / 1000;
    }
  };

  const jumpToSlide = (slideIndex: number) => {
    const tab = SLIDE_TABS[Math.max(0, Math.min(SLIDE_TABS.length - 1, slideIndex))];
    if (tab) {
      setView("slides");
      seekTo(tab.atMs);
    }
  };

  const togglePlay = () => {
    setView("slides");
    if (timeMs >= HOME_TUTORIAL_DURATION_MS - 150) {
      seekTo(0);
    }
    const next = !isPlaying;
    setIsPlaying(next);
    if (audioRef.current && HOME_TUTORIAL_AUDIO_URL) {
      if (next) {
        audioRef.current.play().catch(() => {});
      } else {
        audioRef.current.pause();
      }
    }
  };

  const handleTrashQuestion = (id: string) => {
    setSkipped((prev) => ({ ...prev, [id]: true }));
    setUndoItem(id);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setUndoItem(null), 4000);
  };

  const handleUndoTrash = () => {
    if (!undoItem) return;
    setSkipped((prev) => {
      const next = { ...prev };
      delete next[undoItem];
      return next;
    });
    setUndoItem(null);
  };

  // Interactive Slide 1 calculations
  const readingRetention = Math.max(12, Math.round(68 - (wordsCount / 1500) * 48));
  const interactiveRetention = Math.min(92, readingRetention + (handsOnEnabled ? 36 : 0));

  // Interactive Slide 3 SVG wave path
  const wavePath = useMemo(() => {
    const pts: string[] = [];
    for (let i = 0; i <= 28; i++) {
      const x = 14 + i * 14;
      const phase = (i / 28) * Math.PI * 2 * (1 + demoSlider / 50);
      const y = 64 - Math.sin(phase) * (12 + demoSlider * 0.42);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(" ");
  }, [demoSlider]);

  const progressPct = Math.min(100, (timeMs / HOME_TUTORIAL_DURATION_MS) * 100);

  return (
    <section className="overflow-hidden rounded-2xl border border-[#1e2d3b] bg-[#0b1117]/95 shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
      {HOME_TUTORIAL_AUDIO_URL && (
        <audio ref={audioRef} src={HOME_TUTORIAL_AUDIO_URL} preload="metadata" />
      )}

      {/* Embedded Marimo Lesson Top Chrome (Clean & Jargon-Free) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e2d3b] bg-[#111a23] px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <FrogWizardIcon size={26} />
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#edf4f7] sm:text-sm">
              Meet MarimoWiz
            </span>
            <span className="rounded-full border border-[#34d399]/35 bg-[#0d3328] px-2 py-0.5 font-mono text-[10px] text-[#a7f3d0]">
              Interactive Marimo Lesson
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setView(view === "warmup" ? "slides" : "warmup");
            }}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              view === "warmup"
                ? "border-[#fbbf24] bg-[#332609] text-[#fde68a]"
                : "border-[#1e2d3b] bg-[#0b1117] text-[#869eb0] hover:border-[#2dd4bf]/50 hover:text-[#edf4f7]"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-[#fbbf24]" />
            <span>{view === "warmup" ? "Back to Slides" : "Try 2-Question Warm-up"}</span>
          </button>

          <CopyButton
            text={agentInstallPrompt}
            label="Run in Your AI Assistant"
            copiedLabel="Prompt Copied!"
            variant="gold"
            size="sm"
          />
        </div>
      </div>

      {/* Clickable Slide Step Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#1e2d3b] bg-[#081018] px-4 py-2">
        {SLIDE_TABS.map((tab) => {
          const isCurrent = view === "slides" && activeSlide === tab.index;
          return (
            <button
              key={tab.index}
              type="button"
              onClick={() => jumpToSlide(tab.index)}
              className={`shrink-0 rounded-full border px-3 py-1 font-mono text-[11px] transition-colors ${
                isCurrent
                  ? "border-[#34d399] bg-[#0d3328] text-[#a7f3d0]"
                  : "border-[#1e2d3b] bg-[#111a23]/70 text-[#869eb0] hover:border-[#2dd4bf]/45 hover:text-[#edf4f7]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main Slide Canvas */}
      <div className="relative min-h-[370px] bg-gradient-to-b from-[#0b1117] to-[#081018] p-5 sm:min-h-[400px] sm:p-8">
        {view === "warmup" ? (
          /* Interactive Socratic Warm-up Mode (shows visitors how MarimoWiz checks in first) */
          <div className="mx-auto max-w-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#fbbf24]">
                  Quick Socratic Check-In (Answers Stay Private on Your Device)
                </p>
                <h2 className="mt-1 text-xl font-bold text-[#edf4f7]">
                  Before we start—two 5-second questions
                </h2>
                <p className="mt-1 text-sm text-[#869eb0]">
                  Pick what fits, or hit the trash icon on any question you don&apos;t feel like answering.
                </p>
              </div>
              {undoItem && (
                <button
                  type="button"
                  onClick={handleUndoTrash}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#fbbf24]/50 bg-[#332609] px-2.5 py-1 text-xs text-[#fde68a]"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  Undo skip
                </button>
              )}
            </div>

            <div className="space-y-3">
              {WARMUP_QUESTIONS.map((q, idx) => {
                if (skipped[q.id]) return null;
                return (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[#1e2d3b] bg-[#111a23] p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-medium text-[#edf4f7]">
                        <span className="mr-2 font-mono text-xs text-[#34d399]">Q{idx + 1}</span>
                        {q.prompt}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleTrashQuestion(q.id)}
                        title="Skip this question"
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#1e2d3b] bg-[#0b1117] px-2 py-1 text-[11px] text-[#869eb0] transition-colors hover:border-rose-400/50 hover:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                        Skip
                      </button>
                    </div>

                    <div className="mt-3 grid gap-2">
                      {q.options.map((opt) => {
                        const selected = answers[q.id] === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              setAnswers((prev) => ({ ...prev, [q.id]: opt }));
                              if (q.id === "q2" && opt.includes("1-paste")) {
                                jumpToSlide(4);
                              }
                            }}
                            className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors sm:text-sm ${
                              selected
                                ? "border-[#34d399] bg-[#0d3328] text-[#edf4f7]"
                                : "border-[#1e2d3b] bg-[#050a0f] text-[#869eb0] hover:border-[#2dd4bf]/45 hover:text-[#edf4f7]"
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs text-[#869eb0]">
                Notice how fast that felt? That&apos;s what your AI assistant does before building any lesson.
              </span>
              <button
                type="button"
                onClick={() => {
                  setView("slides");
                  seekTo(0);
                  setIsPlaying(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#34d399] px-4 py-2 text-xs font-semibold text-[#050a0f] hover:bg-[#6ee7b7]"
              >
                Start the Slideshow
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : (
          /* 6 Interactive Marimo Slides */
          <div className="mx-auto flex max-w-3xl flex-col justify-between pb-10">
            {/* SLIDE 0: THE PROBLEM */}
            {activeSlide === 0 && (
              <div className="space-y-5">
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#fbbf24]">
                    Slide 1 of 6 · The Problem
                  </span>
                  <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#edf4f7] sm:text-3xl">
                    Long AI answers feel helpful—until tomorrow.
                  </h2>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#869eb0]">
                    Ask any AI to explain a new topic and it dumps a wall of paragraphs. Reading feels productive,
                    but without testing your intuition or poking an example, most of it disappears overnight.
                  </p>
                  {answers.q1 && (
                    <p className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-[#34d399]/30 bg-[#0d3328]/70 px-2.5 py-1 text-xs text-[#a7f3d0]">
                      <Sparkles className="h-3.5 w-3.5" />
                      You noted: &ldquo;{answers.q1}&rdquo; — watch what happens below.
                    </p>
                  )}
                </div>

                {/* Interactive Marimo Widget Simulation */}
                <div className="rounded-xl border border-[#1e2d3b] bg-[#111a23] p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <label className="flex flex-1 flex-col gap-1.5 text-xs text-[#edf4f7]">
                      <span className="flex items-center justify-between">
                        <span>Length of AI text explanation</span>
                        <span className="font-mono text-[#fbbf24]">{wordsCount} words</span>
                      </span>
                      <input
                        id="words-slider"
                        type="range"
                        min={100}
                        max={1500}
                        step={100}
                        value={wordsCount}
                        onChange={(e) => setWordsCount(Number(e.target.value))}
                        className="accent-[#34d399]"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => setHandsOnEnabled((v) => !v)}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                        handsOnEnabled
                          ? "border-[#34d399] bg-[#0d3328] text-[#a7f3d0]"
                          : "border-[#1e2d3b] bg-[#050a0f] text-[#869eb0]"
                      }`}
                    >
                      Hands-on visuals: {handsOnEnabled ? "ON" : "OFF"}
                    </button>
                  </div>

                  <div className="mt-5 space-y-3">
                    <div>
                      <div className="mb-1 flex justify-between text-xs text-[#869eb0]">
                        <span>Just reading a {wordsCount}-word AI reply</span>
                        <span className="font-mono text-[#fde68a]">{readingRetention}% sticks tomorrow</span>
                      </div>
                      <div className="h-3 w-full overflow-hidden rounded-full bg-[#050a0f]">
                        <div
                          className="h-full rounded-full bg-[#fbbf24] transition-all duration-300"
                          style={{ width: `${readingRetention}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex justify-between text-xs text-[#edf4f7]">
                        <span>Playing with a MarimoWiz interactive lesson</span>
                        <span className="font-mono text-[#34d399]">{interactiveRetention}% sticks tomorrow</span>
                      </div>
                      <div className="h-3 w-full overflow-hidden rounded-full bg-[#050a0f]">
                        <div
                          className="h-full rounded-full bg-[#34d399] transition-all duration-300"
                          style={{ width: `${interactiveRetention}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SLIDE 1: THE FIX */}
            {activeSlide === 1 && (
              <div className="space-y-5">
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#34d399]">
                    Slide 2 of 6 · The Fix
                  </span>
                  <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#edf4f7] sm:text-3xl">
                    First check what you know. Then build a playground.
                  </h2>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#869eb0]">
                    Instead of guessing your level and lecturing, MarimoWiz pauses for two tiny check-in questions
                    so your AI assistant explains only what you actually need—in plain visuals you can touch.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#1e2d3b] bg-[#111a23] p-4">
                    <p className="font-mono text-[11px] text-[#fbbf24]">STEP 1 · QUICK CHECK-IN</p>
                    <p className="mt-2 text-sm font-medium text-[#edf4f7]">
                      &ldquo;How do you like seeing a new idea explained?&rdquo;
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {["Try a slider", "See a quick diagram", "Skip this question"].map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setSlide2Choice(opt)}
                          className={`rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
                            slide2Choice === opt
                              ? "border-[#34d399] bg-[#0d3328] text-[#edf4f7]"
                              : "border-[#1e2d3b] bg-[#050a0f] text-[#869eb0] hover:text-[#edf4f7]"
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#34d399]/35 bg-[#0d3328]/35 p-4">
                    <p className="font-mono text-[11px] text-[#34d399]">STEP 2 · ADAPTED LESSON</p>
                    <p className="mt-2 text-sm font-medium text-[#edf4f7]">
                      {slide2Choice === "Skip this question"
                        ? "No problem—skipped! Your assistant jumps straight into a clean visual deck."
                        : `Got it (“${slide2Choice}”)! Your assistant skips the fluff and builds interactive controls right next to your chat.`}
                    </p>
                    <p className="mt-2 text-xs text-[#869eb0]">
                      You stay in control of the pace. Trash any question you don&apos;t want to answer.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* SLIDE 2: PLAYABLE SLIDES & GUIDED VOICE */}
            {activeSlide === 2 && (
              <div className="space-y-5">
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#34d399]">
                    Slide 3 of 6 · Playable Slides + Voice Guide
                  </span>
                  <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#edf4f7] sm:text-3xl">
                    Press Play—and watch the visuals move with the story.
                  </h2>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#869eb0]">
                    Every lesson has a scrubbable timeline like a short video, except the slides are alive.
                    You can drag any slider yourself, rewind 5 seconds, or turn on captions anytime.
                  </p>
                </div>

                <div
                  className={`rounded-xl border bg-[#111a23] p-4 transition-all sm:p-5 ${
                    sliderHighlighted
                      ? "border-[#34d399] shadow-[0_0_0_2px_rgba(52,211,153,0.45)]"
                      : "border-[#1e2d3b]"
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-[#edf4f7]">
                      Try dragging this live control (or press Play to watch it move by itself)
                    </span>
                    <span className="rounded bg-[#050a0f] px-2 py-0.5 font-mono text-xs text-[#34d399]">
                      {demoSlider}%
                    </span>
                  </div>

                  <input
                    id="demo-slider"
                    type="range"
                    min={10}
                    max={100}
                    value={demoSlider}
                    onChange={(e) => setDemoSlider(Number(e.target.value))}
                    className="w-full accent-[#34d399]"
                  />

                  <svg
                    viewBox="0 0 420 128"
                    className="mt-3 w-full rounded-lg border border-[#1e2d3b] bg-[#050a0f]"
                  >
                    <line
                      x1="14"
                      y1="64"
                      x2="406"
                      y2="64"
                      stroke="#1e2d3b"
                      strokeDasharray="4 4"
                    />
                    <polyline
                      fill="none"
                      stroke="#34d399"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={wavePath}
                    />
                    <text
                      x="14"
                      y="20"
                      fill="#869eb0"
                      fontSize="11"
                      fontFamily="monospace"
                    >
                      Live response · drag slider or scrub timeline below
                    </text>
                  </svg>
                </div>
              </div>
            )}

            {/* SLIDE 3: PRIVACY & FREE SHARING */}
            {activeSlide === 3 && (
              <div className="space-y-5">
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#34d399]">
                    Slide 4 of 6 · Private & Free to Share
                  </span>
                  <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#edf4f7] sm:text-3xl">
                    Your answers stay private. Your lessons help everyone.
                  </h2>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#869eb0]">
                    Learning works best when you feel safe guessing wrong. MarimoWiz keeps your personal answers
                    locked on your own laptop and never publishes anything without your click.
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPrivacyView("local")}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                      privacyView === "local"
                        ? "border-[#34d399] bg-[#0d3328] text-[#a7f3d0]"
                        : "border-[#1e2d3b] bg-[#111a23] text-[#869eb0]"
                    }`}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Stays on Your Laptop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrivacyView("shared")}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                      privacyView === "shared"
                        ? "border-[#fbbf24] bg-[#332609] text-[#fde68a]"
                        : "border-[#1e2d3b] bg-[#111a23] text-[#869eb0]"
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Shared When You Click Confirm
                  </button>
                </div>

                {privacyView === "local" ? (
                  <div className="rounded-xl border border-[#34d399]/35 bg-[#111a23] p-5 space-y-2.5 text-sm text-[#edf4f7]">
                    <p className="flex items-center gap-2">
                      <span className="text-[#34d399]">✓</span>
                      Your warm-up answers and guesses stay strictly on your own computer.
                    </p>
                    <p className="flex items-center gap-2">
                      <span className="text-[#34d399]">✓</span>
                      Saved cleanly in its own folder—never clutters your work files.
                    </p>
                    <p className="flex items-center gap-2">
                      <span className="text-[#34d399]">✓</span>
                      Your AI assistant can never upload a lesson behind your back.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#fbbf24]/35 bg-[#111a23] p-5 space-y-2.5 text-sm text-[#edf4f7]">
                    <p className="flex items-center gap-2">
                      <span className="text-[#fbbf24]">✓</span>
                      Only the finished interactive slides, blank warm-up questions, and voice recording are shared.
                    </p>
                    <p className="flex items-center gap-2">
                      <span className="text-[#fbbf24]">✓</span>
                      Anyone can replay your lesson in their browser or pull it into their AI assistant for $0.
                    </p>
                    <p className="flex items-center gap-2">
                      <span className="text-[#fbbf24]">✓</span>
                      You can delete your own shared lessons anytime from your Profile tab.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* SLIDE 4: HOW TO INSTALL & RUN THIS TUTORIAL INSIDE YOUR AI ASSISTANT */}
            {activeSlide === 4 && (
              <div className="space-y-4">
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#fbbf24]">
                    Slide 5 of 6 · Try It in 30 Seconds
                  </span>
                  <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#edf4f7] sm:text-3xl">
                    Let your AI assistant install &amp; run this tutorial with you.
                  </h2>
                  <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#869eb0]">
                    No manual setup needed. Copy this single prompt and paste it into{" "}
                    <span className="text-[#edf4f7]">Codex</span>,{" "}
                    <span className="text-[#edf4f7]">Claude</span>, or{" "}
                    <span className="text-[#edf4f7]">Antigravity</span>—your assistant will install MarimoWiz
                    right inside your chat thread and open this live tutorial with you.
                  </p>
                </div>

                {/* Big 1-Click Agent Install + Tutorial Prompt */}
                <div className="rounded-xl border border-[#fbbf24]/50 bg-[#332609]/35 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#fde68a]">
                      Paste this into your AI assistant chat:
                    </span>
                    <CopyButton
                      text={agentInstallPrompt}
                      label="Copy 1-Paste Setup Prompt"
                      copiedLabel="Copied! Paste in your AI chat"
                      variant="gold"
                      size="md"
                    />
                  </div>
                  <pre className="overflow-x-auto rounded-lg border border-[#1e2d3b] bg-[#050a0f] p-3 font-mono text-xs leading-relaxed text-[#edf4f7] whitespace-pre-wrap">
                    {agentInstallPrompt}
                  </pre>
                </div>

                {/* Compact Terminal 1-liner + Optional ElevenLabs Voice Setup */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#1e2d3b] bg-[#111a23] p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#edf4f7]">
                        Or run the 1-line installer yourself
                      </span>
                      <CopyButton text={installCmd} label="Copy" variant="ghost" size="sm" />
                    </div>
                    <code className="block overflow-x-auto rounded bg-[#050a0f] px-2.5 py-2 font-mono text-[11px] text-[#34d399] whitespace-nowrap">
                      {installCmd}
                    </code>
                  </div>

                  <div className="rounded-xl border border-[#1e2d3b] bg-[#111a23] p-3.5 space-y-2">
                    <button
                      type="button"
                      onClick={() => setShowVoiceHelp((v) => !v)}
                      className="flex w-full items-center justify-between text-left text-xs font-medium text-[#edf4f7]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Volume2 className="h-3.5 w-3.5 text-[#34d399]" />
                        Optional: Add spoken voice (ElevenLabs)
                      </span>
                      <span className="font-mono text-[11px] text-[#34d399]">
                        {showVoiceHelp ? "Hide" : "How?"}
                      </span>
                    </button>
                    {showVoiceHelp ? (
                      <p className="text-xs leading-relaxed text-[#869eb0]">
                        Create a capped text-to-speech key at{" "}
                        <a
                          href="https://elevenlabs.io/app/developers/api-keys"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#34d399] underline"
                        >
                          elevenlabs.io
                        </a>{" "}
                        and paste it into the avatar menu inside MarimoWiz (or skip it—built-in captions work free!).
                      </p>
                    ) : (
                      <p className="text-xs text-[#869eb0]">
                        Works right away with captions. Add a capped ElevenLabs voice key anytime for narration.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* SLIDE 5: SOURCES & NEXT STEPS */}
            {activeSlide === 5 && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[#34d399]">
                      Slide 6 of 6 · Primary Sources &amp; Next Step
                    </span>
                    <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#edf4f7] sm:text-3xl">
                      Every lesson ends with real sources—never fluff.
                    </h2>
                  </div>
                  <Link
                    href="/for-you"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#34d399] px-4 py-2 text-xs font-semibold text-[#050a0f] hover:bg-[#6ee7b7]"
                  >
                    Browse Community Lessons
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="grid gap-3">
                  {PRIMARY_SOURCES.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-start justify-between gap-3 rounded-xl border border-[#1e2d3b] bg-[#111a23] p-3.5 transition-colors hover:border-[#2dd4bf]/50"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#edf4f7]">{src.title}</p>
                        <p className="font-mono text-[11px] text-[#34d399]">{src.author}</p>
                        <p className="mt-1 text-xs text-[#869eb0]">{src.note}</p>
                      </div>
                      <ExternalLink className="h-4 w-4 shrink-0 text-[#869eb0]" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Floating Bottom-Center Closed Captions Pill */}
        {view === "slides" && ccOn && activeCaption && (
          <div className="pointer-events-none absolute inset-x-4 bottom-3 flex justify-center">
            <div className="max-w-xl rounded-full border border-[#1e2d3b] bg-[#050a0f]/92 px-4 py-1.5 text-center text-xs text-[#edf4f7] shadow-lg backdrop-blur-sm sm:text-[13px]">
              {activeCaption}
            </div>
          </div>
        )}
      </div>

      {/* Scrubbable MarimoWiz Transport Bar */}
      <div className="border-t border-[#1e2d3b] bg-[#111a23] px-4 py-3">
        {/* Scrub Rail with Cue Tick Marks */}
        <div
          role="slider"
          aria-label="Lesson timeline"
          aria-valuemin={0}
          aria-valuemax={HOME_TUTORIAL_DURATION_MS}
          aria-valuenow={timeMs}
          tabIndex={0}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            setView("slides");
            seekTo(Math.round(frac * HOME_TUTORIAL_DURATION_MS));
          }}
          className="relative mb-3 h-2.5 w-full cursor-pointer rounded-full bg-[#050a0f] border border-[#1e2d3b]"
        >
          <div
            className="h-full rounded-full bg-[#34d399] transition-[width] duration-75"
            style={{ width: `${progressPct}%` }}
          />
          {HOME_TUTORIAL_CUES.map((cue, idx) => {
            const left = (cue.at_ms / HOME_TUTORIAL_DURATION_MS) * 100;
            return (
              <span
                key={`${cue.type}-${idx}`}
                title={cue.type === "slide" ? `Slide ${Number(cue.target) + 1}` : "Interactive move"}
                className={`absolute top-1/2 h-3 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                  cue.type === "set_value" ? "bg-[#fbbf24]" : "bg-[#edf4f7]/70"
                }`}
                style={{ left: `${left}%` }}
              />
            );
          })}
        </div>

        {/* Transport Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#34d399] px-3.5 text-xs font-semibold text-[#050a0f] hover:bg-[#6ee7b7]"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? "Pause" : timeMs > 0 && timeMs < HOME_TUTORIAL_DURATION_MS ? "Resume" : "Play Guided Tour"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                seekTo(0);
                setWordsCount(900);
                setDemoSlider(42);
              }}
              title="Restart slideshow"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#1e2d3b] bg-[#0b1117] text-[#869eb0] hover:border-[#2dd4bf]/50 hover:text-[#edf4f7]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <span className="font-mono text-xs tabular-nums text-[#869eb0]">
              {formatTime(timeMs)} / {formatTime(HOME_TUTORIAL_DURATION_MS)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCcOn((v) => !v)}
              className={`inline-flex h-9 items-center gap-1 rounded-lg border px-2.5 font-mono text-xs transition-colors ${
                ccOn
                  ? "border-[#34d399]/60 bg-[#0d3328] text-[#a7f3d0]"
                  : "border-[#1e2d3b] bg-[#0b1117] text-[#869eb0]"
              }`}
            >
              <Captions className="h-3.5 w-3.5" />
              CC
            </button>

            <button
              type="button"
              disabled={activeSlide === 0}
              onClick={() => jumpToSlide(activeSlide - 1)}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#1e2d3b] bg-[#0b1117] px-2.5 text-xs text-[#edf4f7] hover:border-[#2dd4bf]/50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={activeSlide >= SLIDE_TABS.length - 1}
              onClick={() => jumpToSlide(activeSlide + 1)}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#1e2d3b] bg-[#0b1117] px-2.5 text-xs text-[#edf4f7] hover:border-[#2dd4bf]/50 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
