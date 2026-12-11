"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Captions,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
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

const SLIDE_TABS = [
  { index: 0, label: "The Problem", atMs: 0 },
  { index: 1, label: "The Fix", atMs: 7200 },
  { index: 2, label: "Playable Slides", atMs: 14500 },
  { index: 3, label: "Sharing", atMs: 23000 },
  { index: 4, label: "Try It", atMs: 30000 },
  { index: 5, label: "Sources", atMs: 36500 },
];

const PRIMARY_SOURCES = [
  {
    title: "Active learning increases student performance across STEM",
    author: "Freeman et al. (2014), PNAS",
    url: "https://www.pnas.org/doi/10.1073/pnas.1319030111",
    note: "Analysis of 225 studies showing active, hands-on learning beats passive reading.",
  },
  {
    title: "Marimo Reactive Notebooks and Slides",
    author: "Marimo Documentation",
    url: "https://docs.marimo.io",
    note: "Every MarimoWiz lesson is a clean playable Marimo file you can edit anytime.",
  },
  {
    title: "The Thinker's Guide to Socratic Questioning",
    author: "Paul and Elder (2006)",
    url: "https://www.criticalthinking.org",
    note: "Why two focused questions before a lesson make ideas click faster.",
  },
];

function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function HomeSocraticDeck({ repoSlug }: HomeSocraticDeckProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [timeMs, setTimeMs] = useState(0);
  const [ccOn, setCcOn] = useState(true);
  const [soundOn, setSoundOn] = useState(true);

  // Interactive widgets inside the slides
  const [wordsCount, setWordsCount] = useState(900);
  const [handsOnEnabled, setHandsOnEnabled] = useState(true);
  const [demoSlider, setDemoSlider] = useState(42);
  const [sliderHighlighted, setSliderHighlighted] = useState(false);
  const [shareTab, setShareTab] = useState<"share" | "private">("share");
  const [slide2Choice, setSlide2Choice] = useState<string>("Try a slider");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastAppliedCueRef = useRef<number>(-1);
  const lastSpokenIdxRef = useRef<number>(-1);

  const installCmd = `curl -fsSL https://raw.githubusercontent.com/${repoSlug}/main/install.sh | bash`;
  const agentInstallPrompt = `Please install MarimoWiz for me by running:\n${installCmd}\nThen connect the marimowiz tool, open the "meet-marimowiz" tutorial lesson, and walk me through it interactively right here in our chat.`;

  const activeSlide = useMemo(() => {
    let slide = 0;
    for (const cue of HOME_TUTORIAL_CUES) {
      if (cue.at_ms <= timeMs && cue.type === "slide") {
        slide = Number(cue.target) || 0;
      }
    }
    return slide;
  }, [timeMs]);

  const activeCaptionIndex = useMemo(() => {
    return HOME_TUTORIAL_CAPTIONS.findIndex(
      (c) => timeMs >= c.start_ms && timeMs <= c.end_ms
    );
  }, [timeMs]);

  const activeCaption =
    activeCaptionIndex >= 0 ? HOME_TUTORIAL_CAPTIONS[activeCaptionIndex].text : null;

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
          window.setTimeout(() => setSliderHighlighted(false), 1600);
        }
      }
    });
  }, [isPlaying, timeMs]);

  // Fallback speech narration when playing unmuted without pre-rendered mp3
  useEffect(() => {
    if (HOME_TUTORIAL_AUDIO_URL) return;
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

    if (!isPlaying || !soundOn) {
      window.speechSynthesis.cancel();
      return;
    }

    if (activeCaptionIndex >= 0 && lastSpokenIdxRef.current !== activeCaptionIndex) {
      lastSpokenIdxRef.current = activeCaptionIndex;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(
        HOME_TUTORIAL_CAPTIONS[activeCaptionIndex].text
      );
      utter.rate = 1.04;
      utter.pitch = 1.0;
      window.speechSynthesis.speak(utter);
    }
  }, [isPlaying, soundOn, activeCaptionIndex]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Smooth 60fps virtual clock (or real <audio> clock when mp3 is present)
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(100, Math.max(0, now - lastNow));
      lastNow = now;

      if (audioRef.current && HOME_TUTORIAL_AUDIO_URL) {
        const ms = Math.round(audioRef.current.currentTime * 1000);
        setTimeMs(ms);
        if (audioRef.current.ended || ms >= HOME_TUTORIAL_DURATION_MS) {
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
    let lastIdx = -1;
    HOME_TUTORIAL_CUES.forEach((cue, idx) => {
      if (cue.at_ms <= clamped) lastIdx = idx;
    });
    lastAppliedCueRef.current = lastIdx;
    lastSpokenIdxRef.current = -1;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current && HOME_TUTORIAL_AUDIO_URL) {
      audioRef.current.currentTime = clamped / 1000;
    }
  };

  const jumpToSlide = (slideIndex: number) => {
    const tab = SLIDE_TABS[Math.max(0, Math.min(SLIDE_TABS.length - 1, slideIndex))];
    if (tab) {
      seekTo(tab.atMs);
    }
  };

  const togglePlay = () => {
    if (timeMs >= HOME_TUTORIAL_DURATION_MS - 150) {
      seekTo(0);
    }
    const next = !isPlaying;
    setIsPlaying(next);
    if (audioRef.current && HOME_TUTORIAL_AUDIO_URL) {
      audioRef.current.muted = !soundOn;
      if (next) {
        audioRef.current.play().catch(() => {});
      } else {
        audioRef.current.pause();
      }
    }
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    if (audioRef.current) {
      audioRef.current.muted = !next;
    }
    if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  };

  const readingRetention = Math.max(12, Math.round(68 - (wordsCount / 1500) * 48));
  const interactiveRetention = Math.min(92, readingRetention + (handsOnEnabled ? 36 : 0));

  const wavePath = useMemo(() => {
    const pts: string[] = [];
    for (let i = 0; i <= 28; i++) {
      const x = 14 + i * 14;
      const phase = (i / 28) * Math.PI * 2 * (1 + demoSlider / 50);
      const y = 56 - Math.sin(phase) * (10 + demoSlider * 0.36);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(" ");
  }, [demoSlider]);

  const progressPct = Math.min(100, (timeMs / HOME_TUTORIAL_DURATION_MS) * 100);

  return (
    <section className="overflow-hidden rounded-lg border border-[#232830] bg-[#0e1014]">
      {HOME_TUTORIAL_AUDIO_URL && (
        <audio ref={audioRef} src={HOME_TUTORIAL_AUDIO_URL} preload="metadata" />
      )}

      {/* Calm Minimal Deck Header */}
      <div className="flex items-center justify-between gap-3 border-b border-[#232830] bg-[#14171c] px-5 py-3">
        <div className="flex items-center gap-2.5">
          <FrogWizardIcon size={24} />
          <span className="font-sans text-sm font-medium text-[#fafafa]">
            Meet MarimoWiz
          </span>
        </div>
        <span className="font-mono text-xs tabular-nums text-[#7d8590]">
          {activeSlide + 1} / {SLIDE_TABS.length}
        </span>
      </div>

      {/* Calm OpenCode-style Underlined Slide Tabs (Sans-serif) */}
      <div className="flex items-center gap-5 overflow-x-auto border-b border-[#232830] bg-[#0e1014] px-5">
        {SLIDE_TABS.map((tab) => {
          const isCurrent = activeSlide === tab.index;
          return (
            <button
              key={tab.index}
              type="button"
              onClick={() => jumpToSlide(tab.index)}
              className={`relative shrink-0 py-2.5 font-sans text-xs transition-colors sm:text-[13px] ${
                isCurrent
                  ? "font-medium text-[#fafafa]"
                  : "text-[#7d8590] hover:text-[#d0d7de]"
              }`}
            >
              {tab.label}
              {isCurrent && (
                <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#fafafa]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Standardized Fixed-Height Slide Stage (Zero Layout Jump Between Slides) */}
      <div className="relative h-[400px] overflow-hidden bg-[#0c0e11] px-5 py-6 sm:h-[370px] sm:px-8 sm:py-7">
        <div className="mx-auto flex h-full max-w-2xl flex-col justify-between pb-9">
          {/* SLIDE 0: THE PROBLEM */}
          {activeSlide === 0 && (
            <div className="flex h-full flex-col justify-between gap-4">
              <div>
                <h2 className="font-sans text-xl font-semibold tracking-[-0.02em] text-[#fafafa] sm:text-2xl">
                  Long AI answers are easy to skim and easy to forget.
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#8f96a3]">
                  When you ask an AI to explain something new, it writes a wall of paragraphs. Reading feels productive in the moment, but without testing an example yourself, most of it fades by tomorrow.
                </p>
              </div>

              <div className="rounded-md border border-[#232830] bg-[#14171c] p-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <label className="flex flex-1 flex-col gap-1.5 text-xs text-[#d0d7de]">
                    <span className="flex items-center justify-between">
                      <span>Length of AI text reply</span>
                      <span className="font-mono text-xs tabular-nums text-[#a1a8b3]">
                        {wordsCount} words
                      </span>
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
                    className={`h-8 rounded-[4px] border px-3 font-sans text-xs font-medium transition-colors ${
                      handsOnEnabled
                        ? "border-[#34d399]/50 bg-[#142922] text-[#a7f3d0]"
                        : "border-[#2a303a] bg-[#0e1014] text-[#8f96a3]"
                    }`}
                  >
                    Interactive visuals: {handsOnEnabled ? "On" : "Off"}
                  </button>
                </div>

                <div className="mt-4 space-y-3">
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-[#8f96a3]">
                      <span>Reading a {wordsCount}-word AI reply</span>
                      <span className="font-mono text-xs tabular-nums text-[#8f96a3]">
                        {readingRetention}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-sm bg-[#0c0e11]">
                      <div
                        className="h-full rounded-sm bg-[#525a66] transition-all duration-300"
                        style={{ width: `${readingRetention}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-xs text-[#fafafa]">
                      <span>Playing with a MarimoWiz lesson</span>
                      <span className="font-mono text-xs tabular-nums text-[#34d399]">
                        {interactiveRetention}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-sm bg-[#0c0e11]">
                      <div
                        className="h-full rounded-sm bg-[#34d399] transition-all duration-300"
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
            <div className="flex h-full flex-col justify-between gap-4">
              <div>
                <h2 className="font-sans text-xl font-semibold tracking-[-0.02em] text-[#fafafa] sm:text-2xl">
                  Check what you already know, then build around it.
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#8f96a3]">
                  Before writing a lesson, your assistant pauses for two short check-in questions so it meets you at your exact level. Skip any question you do not want to answer.
                </p>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="rounded-md border border-[#232830] bg-[#14171c] p-4">
                  <p className="text-xs font-medium text-[#7d8590]">Step 1. Quick check-in</p>
                  <p className="mt-2 text-sm font-medium text-[#fafafa]">
                    How do you like seeing a new idea explained?
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {["Try a slider", "See a diagram", "Skip question"].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSlide2Choice(opt)}
                        className={`rounded-[4px] border px-2.5 py-1 font-sans text-xs transition-colors ${
                          slide2Choice === opt
                            ? "border-[#fafafa] bg-[#fafafa] font-medium text-[#0c0e11]"
                            : "border-[#2a303a] bg-[#0e1014] text-[#a1a8b3] hover:text-[#fafafa]"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-md border border-[#232830] bg-[#14171c] p-4">
                  <p className="text-xs font-medium text-[#34d399]">Step 2. Tailored lesson</p>
                  <p className="mt-2 text-sm leading-relaxed text-[#fafafa]">
                    {slide2Choice === "Skip question"
                      ? "Skipped cleanly. Your assistant moves right into a clean visual deck."
                      : `Got it ("${slide2Choice}"). Your assistant cuts the fluff and builds interactive visuals right beside your chat.`}
                  </p>
                  <p className="mt-2 text-xs text-[#7d8590]">
                    You control the pace on every round.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 2: PLAYABLE SLIDES */}
          {activeSlide === 2 && (
            <div className="flex h-full flex-col justify-between gap-4">
              <div>
                <h2 className="font-sans text-xl font-semibold tracking-[-0.02em] text-[#fafafa] sm:text-2xl">
                  Play with the visuals while a voice walks you through it.
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#8f96a3]">
                  Every lesson works like a short video you can touch. Drag any slider yourself, rewind a few seconds, or follow along with captions.
                </p>
              </div>

              <div
                className={`rounded-md border bg-[#14171c] p-4 transition-colors ${
                  sliderHighlighted ? "border-[#34d399]" : "border-[#232830]"
                }`}
              >
                <div className="mb-2.5 flex items-center justify-between gap-3">
                  <span className="text-xs text-[#d0d7de]">
                    Drag this control, or hit Play to watch it move automatically
                  </span>
                  <span className="font-mono text-xs tabular-nums text-[#34d399]">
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
                  viewBox="0 0 420 112"
                  className="mt-3 w-full rounded border border-[#232830] bg-[#0c0e11]"
                >
                  <line
                    x1="14"
                    y1="56"
                    x2="406"
                    y2="56"
                    stroke="#232830"
                    strokeDasharray="4 4"
                  />
                  <polyline
                    fill="none"
                    stroke="#34d399"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={wavePath}
                  />
                </svg>
              </div>
            </div>
          )}

          {/* SLIDE 3: SHARING */}
          {activeSlide === 3 && (
            <div className="flex h-full flex-col justify-between gap-4">
              <div>
                <h2 className="font-sans text-xl font-semibold tracking-[-0.02em] text-[#fafafa] sm:text-2xl">
                  Learn it once, then share what made it click.
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#8f96a3]">
                  When a lesson finally clears up a tricky idea, publish it with one confirmation click so anyone else can replay it in their browser or open it in their own assistant.
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShareTab("share")}
                    className={`h-8 rounded-[4px] border px-3 font-sans text-xs font-medium transition-colors ${
                      shareTab === "share"
                        ? "border-[#fafafa] bg-[#fafafa] text-[#0c0e11]"
                        : "border-[#2a303a] bg-[#14171c] text-[#a1a8b3] hover:text-[#fafafa]"
                    }`}
                  >
                    What gets shared
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareTab("private")}
                    className={`h-8 rounded-[4px] border px-3 font-sans text-xs font-medium transition-colors ${
                      shareTab === "private"
                        ? "border-[#fafafa] bg-[#fafafa] text-[#0c0e11]"
                        : "border-[#2a303a] bg-[#14171c] text-[#a1a8b3] hover:text-[#fafafa]"
                    }`}
                  >
                    What stays on your laptop
                  </button>
                </div>

                {shareTab === "share" ? (
                  <div className="space-y-2 rounded-md border border-[#232830] bg-[#14171c] p-4 text-sm text-[#d0d7de]">
                    <p>The interactive slides, live visuals, and recorded walkthrough.</p>
                    <p>The blank warm-up questions so the next learner can test themselves too.</p>
                    <p>Anyone can replay your lesson for free with zero setup.</p>
                  </div>
                ) : (
                  <div className="space-y-2 rounded-md border border-[#232830] bg-[#14171c] p-4 text-sm text-[#d0d7de]">
                    <p>Your personal warm-up answers and guesses never leave your laptop.</p>
                    <p>Nothing uploads automatically until you explicitly click Confirm.</p>
                    <p>You can unpublish your lessons anytime from your Profile tab.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SLIDE 4: TRY IT */}
          {activeSlide === 4 && (
            <div className="flex h-full flex-col justify-between gap-3.5">
              <div>
                <h2 className="font-sans text-xl font-semibold tracking-[-0.02em] text-[#fafafa] sm:text-2xl">
                  Install and run this tutorial inside your AI assistant.
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#8f96a3]">
                  Paste this prompt into Codex, Claude, or Antigravity. Your assistant installs MarimoWiz right in the thread and opens this lesson with you.
                </p>
              </div>

              <div className="space-y-2.5 rounded-md border border-[#232830] bg-[#14171c] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#d0d7de]">
                    One-paste assistant prompt
                  </span>
                  <CopyButton
                    text={agentInstallPrompt}
                    label="Copy Prompt"
                    copiedLabel="Copied"
                    variant="primary"
                    size="sm"
                  />
                </div>
                <pre className="overflow-x-auto rounded border border-[#232830] bg-[#0c0e11] p-2.5 font-mono text-[11px] leading-relaxed text-[#d0d7de] whitespace-pre-wrap">
                  {agentInstallPrompt}
                </pre>
                <div className="flex items-center justify-between gap-2 pt-0.5 text-xs text-[#7d8590]">
                  <span>
                    Optional voice narration:{" "}
                    <a
                      href="https://elevenlabs.io/app/developers/api-keys"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#a1a8b3] underline hover:text-[#fafafa]"
                    >
                      add a capped ElevenLabs key
                    </a>{" "}
                    anytime, or use captions.
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 5: SOURCES */}
          {activeSlide === 5 && (
            <div className="flex h-full flex-col justify-between gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-sans text-xl font-semibold tracking-[-0.02em] text-[#fafafa] sm:text-2xl">
                  Real sources at the end of every lesson.
                </h2>
                <Link
                  href="/for-you"
                  className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[#fafafa] px-3 font-sans text-xs font-medium text-[#0c0e11] hover:bg-[#e2e2e6]"
                >
                  Browse Lessons
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid gap-2.5">
                {PRIMARY_SOURCES.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start justify-between gap-3 rounded-md border border-[#232830] bg-[#14171c] px-3.5 py-2.5 transition-colors hover:border-[#363d48]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#fafafa]">{src.title}</p>
                      <p className="text-xs text-[#7d8590]">{src.author}</p>
                    </div>
                    <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7d8590]" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom-Center Closed Captions Pill */}
        {ccOn && activeCaption && (
          <div className="pointer-events-none absolute inset-x-4 bottom-3 flex justify-center">
            <div className="max-w-xl rounded-[4px] border border-[#232830] bg-[#0c0e11]/95 px-3.5 py-1 text-center font-sans text-xs text-[#d0d7de]">
              {activeCaption}
            </div>
          </div>
        )}
      </div>

      {/* Scrubbable Transport Bar */}
      <div className="border-t border-[#232830] bg-[#14171c] px-5 py-3">
        {/* Scrub Rail (Direct 60fps width, zero conflicting CSS transition) */}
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
            seekTo(Math.round(frac * HOME_TUTORIAL_DURATION_MS));
          }}
          className="relative mb-3 h-2 w-full cursor-pointer rounded-full bg-[#0c0e11] border border-[#232830]"
        >
          <div
            className="h-full rounded-full bg-[#34d399]"
            style={{ width: `${progressPct}%` }}
          />
          {HOME_TUTORIAL_CUES.map((cue, idx) => {
            const left = (cue.at_ms / HOME_TUTORIAL_DURATION_MS) * 100;
            return (
              <span
                key={`${cue.type}-${idx}`}
                className="absolute top-1/2 h-2.5 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#fafafa]/55"
                style={{ left: `${left}%` }}
              />
            );
          })}
        </div>

        {/* Transport Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[#fafafa] px-3.5 font-sans text-xs font-medium text-[#0c0e11] transition-colors hover:bg-[#e2e2e6]"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>
                {isPlaying
                  ? "Pause"
                  : timeMs > 0 && timeMs < HOME_TUTORIAL_DURATION_MS
                    ? "Resume"
                    : "Play"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                seekTo(0);
                setWordsCount(900);
                setDemoSlider(42);
              }}
              title="Restart"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-[#2a303a] bg-[#0e1014] text-[#8f96a3] hover:border-[#3e4654] hover:text-[#fafafa]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <span className="font-mono text-xs tabular-nums text-[#7d8590]">
              {formatTime(timeMs)} / {formatTime(HOME_TUTORIAL_DURATION_MS)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleSound}
              title={soundOn ? "Mute voice" : "Unmute voice"}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-[4px] border transition-colors ${
                soundOn
                  ? "border-[#2a303a] bg-[#1c2028] text-[#fafafa]"
                  : "border-[#2a303a] bg-[#0e1014] text-[#7d8590]"
              }`}
            >
              {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setCcOn((v) => !v)}
              className={`inline-flex h-8 items-center gap-1 rounded-[4px] border px-2.5 font-sans text-xs transition-colors ${
                ccOn
                  ? "border-[#2a303a] bg-[#1c2028] text-[#fafafa]"
                  : "border-[#2a303a] bg-[#0e1014] text-[#7d8590]"
              }`}
            >
              <Captions className="h-3.5 w-3.5" />
              CC
            </button>

            <button
              type="button"
              disabled={activeSlide === 0}
              onClick={() => jumpToSlide(activeSlide - 1)}
              className="inline-flex h-8 items-center gap-1 rounded-[4px] border border-[#2a303a] bg-[#0e1014] px-2.5 font-sans text-xs text-[#d0d7de] hover:border-[#3e4654] hover:text-[#fafafa] disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={activeSlide >= SLIDE_TABS.length - 1}
              onClick={() => jumpToSlide(activeSlide + 1)}
              className="inline-flex h-8 items-center gap-1 rounded-[4px] border border-[#2a303a] bg-[#0e1014] px-2.5 font-sans text-xs text-[#d0d7de] hover:border-[#3e4654] hover:text-[#fafafa] disabled:opacity-35"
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
