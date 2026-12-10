"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Captions,
  Code2,
  FastForward,
  Layers,
  Pause,
  Play,
  Rewind,
  Sparkles,
  Upload,
} from "lucide-react";
import type { CueEvent, LessonPlayerProps } from "@/types/marimowiz";
import { formatDurationMs } from "@/lib/agent-prompt";

export interface ResolvedDirectorState {
  slide: number;
  highlight: string | null;
  widgets: Record<string, string | number | boolean>;
}

/**
 * Deterministic timeline state resolver matching `packages/player`.
 * Scanning cues with `at_ms <= timeMs` ensures backward/forward scrubbing
 * always reconstructs the exact slide, highlight, and widget values.
 */
export function resolveStateAt(timeMs: number, cues: CueEvent[]): ResolvedDirectorState {
  let slide = 0;
  let highlight: string | null = null;
  const widgets: Record<string, string | number | boolean> = {};

  const sorted = [...cues].sort((a, b) => a.at_ms - b.at_ms);
  for (const cue of sorted) {
    if (cue.at_ms > timeMs) break;
    if (cue.type === "slide") {
      const parsed = Number(cue.target);
      if (Number.isFinite(parsed)) slide = parsed;
    } else if (cue.type === "highlight") {
      highlight = cue.target === "none" ? null : cue.target;
    } else if (cue.type === "set_value" && cue.value !== undefined) {
      widgets[cue.target] = cue.value;
    }
  }

  return { slide, highlight, widgets };
}

const DEFAULT_THEME_VARS: Record<string, string> = {
  "--sm-bg": "#0b1117",
  "--sm-surface": "#111a23",
  "--sm-text": "#edf4f7",
  "--sm-muted": "#869eb0",
  "--sm-border": "#1e2d3b",
  "--sm-accent": "#34d399",
};

/**
 * Drop-in adapter implementing the exact `LessonPlayerProps` contract from
 * `docs/CONTRACTS.md` so `web/` builds standalone right now and can optionally
 * swap to `@marimowiz/player` after merge with zero prop changes.
 */
export function LessonPlayerAdapter({
  iframeSrc,
  wasmBaseUrl,
  fallbackNotebookCode,
  audioUrl,
  deck,
  hostThemeVars,
  topBarLeft,
  topBarRight,
  onRequestPublish,
  className = "",
}: LessonPlayerProps) {
  const durationMs = Math.max(1000, deck.duration_ms || 45000);
  const [currentMs, setCurrentMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [wasmSrcDoc, setWasmSrcDoc] = useState<string | null>(null);
  const [wasmError, setWasmError] = useState<string | null>(null);
  const [viewCode, setViewCode] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const prevMsRef = useRef(0);
  const lastAppliedKeyRef = useRef("");

  const resolvedState = useMemo(
    () => resolveStateAt(currentMs, deck.cues || []),
    [currentMs, deck.cues]
  );

  const activeCaption = useMemo(() => {
    return (deck.captions || []).find(
      (c) => currentMs >= c.start_ms && currentMs <= c.end_ms
    );
  }, [currentMs, deck.captions]);

  // Fetch & inject <base href> when loading exported WASM HTML from Supabase Storage
  useEffect(() => {
    if (!wasmBaseUrl) {
      setWasmSrcDoc(null);
      return;
    }
    let cancelled = false;
    const baseDir = wasmBaseUrl.endsWith(".html")
      ? wasmBaseUrl.slice(0, wasmBaseUrl.lastIndexOf("/") + 1)
      : wasmBaseUrl.endsWith("/")
        ? wasmBaseUrl
        : `${wasmBaseUrl}/`;
    const indexUrl = wasmBaseUrl.endsWith(".html") ? wasmBaseUrl : `${baseDir}index.html`;

    fetch(indexUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((html) => {
        if (cancelled) return;
        const baseTag = `<base href="${baseDir}">`;
        const patched = html.includes("<head>")
          ? html.replace("<head>", `<head>${baseTag}`)
          : `${baseTag}${html}`;
        setWasmSrcDoc(patched);
        setWasmError(null);
      })
      .catch(() => {
        if (!cancelled) {
          setWasmSrcDoc(null);
          setWasmError("WASM bundle unavailable — showing interactive preview.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [wasmBaseUrl]);

  // Post theme + applyState messages to embedded Marimo iframe
  const postStateToIframe = useCallback(
    (timeMs: number, forwardPlayback: boolean) => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;

      const state = resolveStateAt(timeMs, deck.cues || []);
      let pulseClick: string | null = null;
      if (forwardPlayback && timeMs > prevMsRef.current) {
        const crossed = (deck.cues || []).find(
          (c) => c.type === "click" && c.at_ms > prevMsRef.current && c.at_ms <= timeMs
        );
        if (crossed) pulseClick = crossed.target;
      }

      const key = JSON.stringify({ ...state, pulseClick });
      if (key === lastAppliedKeyRef.current) return;
      lastAppliedKeyRef.current = key;

      win.postMessage(
        {
          source: "socratic-player",
          type: "applyState",
          slide: state.slide,
          highlight: state.highlight,
          widgets: state.widgets,
          pulseClick,
        },
        "*"
      );
    },
    [deck.cues]
  );

  // Sync host theme variables when iframe signals ready
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { source?: string; type?: string } | null;
      if (data?.source === "socratic-director" && data?.type === "ready") {
        iframeRef.current?.contentWindow?.postMessage(
          {
            source: "socratic-player",
            type: "theme",
            vars: { ...DEFAULT_THEME_VARS, ...(hostThemeVars || {}) },
          },
          "*"
        );
        lastAppliedKeyRef.current = "";
        postStateToIframe(currentMs, false);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [currentMs, hostThemeVars, postStateToIframe]);

  // Drive playback off <audio> OR virtual clock fallback when audioUrl is null
  useEffect(() => {
    if (!isPlaying) return;

    if (audioUrl && audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
      audioRef.current.play().catch(() => setIsPlaying(false));
      let raf = 0;
      const syncAudio = () => {
        if (!audioRef.current) return;
        const ms = Math.min(durationMs, audioRef.current.currentTime * 1000);
        setCurrentMs(ms);
        postStateToIframe(ms, true);
        prevMsRef.current = ms;
        if (!audioRef.current.paused && !audioRef.current.ended) {
          raf = window.requestAnimationFrame(syncAudio);
        }
      };
      raf = window.requestAnimationFrame(syncAudio);
      return () => window.cancelAnimationFrame(raf);
    }

    // Virtual clock fallback (deterministic, smooth ~30fps)
    let raf = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const delta = (now - lastTs) * playbackRate;
      lastTs = now;
      setCurrentMs((prev) => {
        const next = prev + delta;
        if (next >= durationMs) {
          setIsPlaying(false);
          postStateToIframe(durationMs, true);
          prevMsRef.current = durationMs;
          return durationMs;
        }
        postStateToIframe(next, true);
        prevMsRef.current = next;
        return next;
      });
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [audioUrl, durationMs, isPlaying, playbackRate, postStateToIframe]);

  const seekTo = (ms: number) => {
    const clamped = Math.max(0, Math.min(durationMs, ms));
    if (audioRef.current) {
      audioRef.current.currentTime = clamped / 1000;
    }
    setCurrentMs(clamped);
    prevMsRef.current = clamped;
    lastAppliedKeyRef.current = "";
    postStateToIframe(clamped, false);
  };

  const togglePlay = () => {
    if (isPlaying) {
      audioRef.current?.pause();
      setIsPlaying(false);
    } else {
      if (currentMs >= durationMs - 200) {
        seekTo(0);
      }
      setIsPlaying(true);
    }
  };

  const hasLiveFrame = Boolean(iframeSrc || wasmSrcDoc);
  const progressPct = (currentMs / durationMs) * 100;

  return (
    <div
      className={`overflow-hidden rounded-xl border border-[#1e2d3b] bg-[#0b1117] ${className}`}
    >
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="metadata"
          onEnded={() => setIsPlaying(false)}
          className="hidden"
        />
      )}

      {/* Compact IDE Player Top Bar */}
      <div className="flex h-11 items-center justify-between gap-2 border-b border-[#1e2d3b] bg-[#111a23] px-3">
        <div className="flex min-w-0 items-center gap-2">
          {topBarLeft ?? (
            <span className="font-mono text-xs text-[#34d399]">
              {deck.mode.toUpperCase()}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] text-[#869eb0]">
          <span className="rounded border border-[#1e2d3b] bg-[#0b1117] px-2 py-0.5">
            Slide {resolvedState.slide + 1} · {formatDurationMs(currentMs)} /{" "}
            {formatDurationMs(durationMs)}
          </span>
          {!hasLiveFrame && fallbackNotebookCode && (
            <button
              type="button"
              onClick={() => setViewCode((v) => !v)}
              className="inline-flex items-center gap-1 rounded border border-[#1e2d3b] bg-[#0b1117] px-2 py-0.5 text-[11px] text-[#edf4f7] hover:border-[#34d399]/60"
            >
              {viewCode ? (
                <>
                  <Layers className="h-3 w-3 text-[#34d399]" /> Stage
                </>
              ) : (
                <>
                  <Code2 className="h-3 w-3 text-[#34d399]" /> Code
                </>
              )}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {onRequestPublish && (
            <button
              type="button"
              onClick={onRequestPublish}
              className="inline-flex items-center gap-1 rounded border border-[#34d399]/50 bg-[#34d399]/15 px-2.5 py-1 font-mono text-[11px] text-[#34d399] hover:bg-[#34d399]/25"
            >
              <Upload className="h-3 w-3" /> Publish
            </button>
          )}
          {topBarRight}
        </div>
      </div>

      {/* Main Presentation Canvas */}
      <div className="relative aspect-[16/10] w-full min-h-[300px] bg-[#070d13] sm:min-h-[380px]">
        {hasLiveFrame ? (
          <iframe
            ref={iframeRef}
            title={deck.title || "MarimoWiz Interactive Lesson"}
            src={wasmSrcDoc ? undefined : iframeSrc || undefined}
            srcDoc={wasmSrcDoc || undefined}
            sandbox="allow-scripts allow-same-origin allow-forms allow-downloads"
            className="h-full w-full border-0 bg-[#0b1117]"
          />
        ) : viewCode && fallbackNotebookCode ? (
          <div className="h-full w-full overflow-auto p-4 font-mono text-xs leading-relaxed text-[#cbd5e1]">
            <div className="mb-2 flex items-center justify-between text-[11px] text-[#869eb0]">
              <span>100% Pure Marimo Python (zero framework injection)</span>
              <span className="text-[#34d399]">marimo edit compatible</span>
            </div>
            <pre className="whitespace-pre-wrap">{fallbackNotebookCode}</pre>
          </div>
        ) : (
          /* Clean interactive fallback when WASM export isn't attached yet */
          <div className="flex h-full w-full flex-col justify-between p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#34d399]/40 bg-[#34d399]/10 px-3 py-1 font-mono text-[11px] text-[#34d399]">
                <Sparkles className="h-3.5 w-3.5" />
                Slide {resolvedState.slide + 1} · Interactive Timeline Preview
              </div>
              {resolvedState.highlight && (
                <span className="rounded border border-[#fbbf24]/50 bg-[#fbbf24]/15 px-2.5 py-0.5 font-mono text-[11px] text-[#fde68a]">
                  Highlight: {resolvedState.highlight}
                </span>
              )}
            </div>

            <div className="my-auto grid gap-4 py-4 sm:grid-cols-2">
              <div className="rounded-lg border border-[#1e2d3b] bg-[#111a23]/90 p-4">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#869eb0]">
                  Active Choreography State
                </p>
                <h3 className="mt-1.5 text-base font-semibold text-[#edf4f7]">
                  {deck.title || "Interactive Marimo Deck"}
                </h3>
                {Object.keys(resolvedState.widgets).length > 0 ? (
                  <div className="mt-3 space-y-2">
                    {Object.entries(resolvedState.widgets).map(([target, val]) => (
                      <div
                        key={target}
                        className="flex items-center justify-between rounded border border-[#34d399]/35 bg-[#0b1117] px-3 py-1.5 font-mono text-xs"
                      >
                        <span className="text-[#869eb0]">{target}</span>
                        <span className="font-semibold text-[#34d399]">{String(val)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2.5 text-xs leading-relaxed text-[#869eb0]">
                    Press Play or scrub the cue ticks below to watch timed slide turns, cell
                    highlights, and reactive Marimo slider updates play deterministically.
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-[#1e2d3b] bg-[#0b1117]/95 p-4 font-mono text-[11px]">
                <div className="mb-2 flex items-center justify-between text-[10px] text-[#869eb0]">
                  <span>PURE PYTHON PREVIEW</span>
                  <span className="text-[#34d399]">marimo.App()</span>
                </div>
                <pre className="max-h-40 overflow-hidden whitespace-pre-wrap text-[#9fb3c4]">
                  {(fallbackNotebookCode || "# Copy Agent Prompt to run live in Marimo").slice(
                    0,
                    460
                  )}
                </pre>
                {wasmError && <p className="mt-2 text-[10px] text-[#fbbf24]">{wasmError}</p>}
              </div>
            </div>

            <div className="h-8" />
          </div>
        )}

        {/* Closed Captions Pill (anchored bottom-center) */}
        {captionsOn && activeCaption && (
          <div className="pointer-events-none absolute inset-x-4 bottom-4 flex justify-center">
            <div className="max-w-2xl rounded-lg border border-[#2dd4bf]/35 bg-[#050a0f]/90 px-4 py-2 text-center text-xs leading-relaxed text-[#edf4f7] shadow-xl backdrop-blur-md sm:text-sm">
              {activeCaption.text}
            </div>
          </div>
        )}
      </div>

      {/* Deterministic Scrubbable Transport Bar (sticky-friendly on mobile with 44px targets) */}
      <div className="border-t border-[#1e2d3b] bg-[#111a23] px-3 py-3 sm:px-4">
        {/* Scrub Rail with Cue Tick Marks */}
        <div className="relative mb-3 flex items-center">
          <div className="pointer-events-none relative h-2 w-full rounded-full bg-[#0b1117]">
            {(deck.cues || []).map((cue, idx) => {
              const pct = Math.min(100, Math.max(0, (cue.at_ms / durationMs) * 100));
              const tickColor =
                cue.type === "slide"
                  ? "bg-[#34d399]"
                  : cue.type === "set_value"
                    ? "bg-[#fbbf24]"
                    : "bg-[#6366f1]";
              return (
                <span
                  key={`${cue.at_ms}-${cue.type}-${idx}`}
                  className={`absolute top-0 h-2 w-1 rounded-full ${tickColor}`}
                  style={{ left: `${pct}%` }}
                />
              );
            })}
            <div
              className="h-2 rounded-full bg-[#34d399]/75"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={durationMs}
            step={100}
            value={Math.round(currentMs)}
            onChange={(e) => seekTo(Number(e.target.value))}
            aria-label="Lesson timeline scrubber"
            className="absolute inset-0 h-6 w-full cursor-pointer opacity-0"
          />
        </div>

        {/* Transport Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlay}
              className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-md border border-[#34d399]/50 bg-[#34d399]/15 px-3 font-mono text-xs font-medium text-[#34d399] hover:bg-[#34d399]/25 sm:h-9"
              aria-label={isPlaying ? "Pause lesson" : "Play lesson"}
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span>{isPlaying ? "Pause" : "Play"}</span>
            </button>

            <button
              type="button"
              onClick={() => seekTo(currentMs - 5000)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#1e2d3b] bg-[#0b1117] text-[#869eb0] hover:border-[#34d399]/50 hover:text-[#edf4f7] sm:h-9 sm:w-9"
              title="Back 5 seconds"
              aria-label="Back 5 seconds"
            >
              <Rewind className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => seekTo(currentMs + 5000)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#1e2d3b] bg-[#0b1117] text-[#869eb0] hover:border-[#34d399]/50 hover:text-[#edf4f7] sm:h-9 sm:w-9"
              title="Forward 5 seconds"
              aria-label="Forward 5 seconds"
            >
              <FastForward className="h-4 w-4" />
            </button>

            <span className="ml-1 font-mono text-xs text-[#869eb0]">
              {formatDurationMs(currentMs)} / {formatDurationMs(durationMs)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setPlaybackRate((r) => (r === 1 ? 1.25 : r === 1.25 ? 1.5 : 1))
              }
              className="h-10 rounded-md border border-[#1e2d3b] bg-[#0b1117] px-2.5 font-mono text-xs text-[#869eb0] hover:border-[#34d399]/50 hover:text-[#edf4f7] sm:h-9"
              title="Playback speed"
            >
              {playbackRate}x
            </button>

            <button
              type="button"
              onClick={() => setCaptionsOn((c) => !c)}
              className={`inline-flex h-10 items-center gap-1 rounded-md border px-2.5 font-mono text-xs transition-colors sm:h-9 ${
                captionsOn
                  ? "border-[#34d399]/50 bg-[#34d399]/15 text-[#34d399]"
                  : "border-[#1e2d3b] bg-[#0b1117] text-[#869eb0]"
              }`}
              aria-label="Toggle closed captions"
            >
              <Captions className="h-4 w-4" />
              <span>CC</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
