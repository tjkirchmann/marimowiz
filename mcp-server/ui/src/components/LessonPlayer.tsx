import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CaptionChunk, CueEvent, DeckJson } from "../types";

export interface LessonPlayerProps {
  iframeSrc?: string | null;
  wasmBaseUrl?: string | null;
  fallbackNotebookCode?: string | null;
  audioUrl?: string | null;
  deck: DeckJson;
  hostThemeVars?: Record<string, string>;
  topBarLeft?: React.ReactNode;
  topBarRight?: React.ReactNode;
  onRequestPublish?: () => void;
  onTimeChange?: (currentMs: number, durationMs: number) => void;
  marimoWarning?: string | null;
  className?: string;
}

export interface ResolvedDirectorState {
  slide: number;
  highlight: string | null;
  widgets: Record<string, string | number | boolean>;
}

/**
 * Deterministic scrub engine: given any timestamp `timeMs`, computes the exact
 * slide, highlight, and widget values from all cues at_ms <= timeMs.
 */
export function resolveStateAt(
  timeMs: number,
  cues: CueEvent[]
): ResolvedDirectorState {
  let slide = 0;
  let highlight: string | null = null;
  const widgets: Record<string, string | number | boolean> = {};

  for (const cue of cues) {
    if (cue.at_ms > timeMs) break;
    if (cue.type === "slide") {
      const idx = parseInt(cue.target, 10);
      if (Number.isFinite(idx) && idx >= 0) slide = idx;
    } else if (cue.type === "highlight") {
      highlight =
        !cue.target || cue.target === "none" || cue.target === "clear"
          ? null
          : cue.target;
    } else if (cue.type === "set_value" && cue.target) {
      widgets[cue.target] = cue.value ?? "";
    }
  }

  return { slide, highlight, widgets };
}

export function findActiveCaption(
  timeMs: number,
  captions: CaptionChunk[]
): CaptionChunk | null {
  for (const c of captions) {
    if (timeMs >= c.start_ms && timeMs <= c.end_ms + 250) {
      return c;
    }
  }
  return null;
}

export function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export const LessonPlayer: React.FC<LessonPlayerProps> = ({
  iframeSrc,
  fallbackNotebookCode,
  audioUrl,
  deck,
  hostThemeVars,
  onTimeChange,
  marimoWarning,
  className,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameTsRef = useRef<number | null>(null);
  const prevTimeMsRef = useRef<number>(0);
  const lastSentSignatureRef = useRef<string>("");

  const [playing, setPlaying] = useState(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [audioDurationMs, setAudioDurationMs] = useState(0);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [iframeReady, setIframeReady] = useState(false);

  const sortedCues = useMemo(
    () => [...(deck.cues || [])].sort((a, b) => a.at_ms - b.at_ms),
    [deck.cues]
  );

  const totalDurationMs = useMemo(() => {
    const maxCue =
      sortedCues.length > 0 ? sortedCues[sortedCues.length - 1].at_ms + 2000 : 0;
    const maxCap =
      deck.captions && deck.captions.length > 0
        ? deck.captions[deck.captions.length - 1].end_ms
        : 0;
    return Math.max(deck.duration_ms || 0, audioDurationMs, maxCue, maxCap, 1000);
  }, [deck.duration_ms, deck.captions, sortedCues, audioDurationMs]);

  // Reset timeline when deck/iframe changes
  useEffect(() => {
    setPlaying(false);
    setCurrentMs(0);
    setAudioDurationMs(0);
    prevTimeMsRef.current = 0;
    lastSentSignatureRef.current = "";
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [iframeSrc, audioUrl, deck.title, deck.duration_ms]);

  useEffect(() => {
    onTimeChange?.(currentMs, totalDurationMs);
  }, [currentMs, totalDurationMs, onTimeChange]);

  const postToIframe = useCallback((payload: Record<string, unknown>) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(payload, "*");
    } catch {
      // ignore cross-origin transient states
    }
  }, []);

  const sendThemeToIframe = useCallback(() => {
    const vars: Record<string, string> = {
      "--sm-bg": "#050a0f",
      "--sm-surface": "#111a23",
      "--sm-text": "#edf4f7",
      "--sm-muted": "#869eb0",
      "--sm-border": "#1e2d3b",
      "--sm-accent": "#34d399",
      ...(hostThemeVars || {}),
    };
    postToIframe({
      source: "socratic-player",
      type: "theme",
      vars,
    });
  }, [hostThemeVars, postToIframe]);

  const syncDirectorAt = useCallback(
    (timeMs: number, allowForwardClick: boolean, force = false) => {
      const state = resolveStateAt(timeMs, sortedCues);
      let pulseClick: string | null = null;

      if (allowForwardClick && timeMs > prevTimeMsRef.current) {
        const crossedClick = sortedCues.find(
          (c) =>
            c.type === "click" &&
            c.at_ms > prevTimeMsRef.current &&
            c.at_ms <= timeMs
        );
        if (crossedClick) {
          pulseClick = crossedClick.target;
        }
      }

      prevTimeMsRef.current = timeMs;
      const sig = JSON.stringify({ ...state, pulseClick });
      if (!force && sig === lastSentSignatureRef.current && !pulseClick) {
        return;
      }
      lastSentSignatureRef.current = sig;

      postToIframe({
        source: "socratic-player",
        type: "applyState",
        slide: state.slide,
        highlight: state.highlight,
        widgets: state.widgets,
        pulseClick,
      });
    },
    [sortedCues, postToIframe]
  );

  // Listen for { source: "socratic-director" | "marimowiz-director", type: "ready" }
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const msg = event.data as { source?: string; type?: string } | null;
      if (!msg || typeof msg !== "object") return;
      if (
        (msg.source === "socratic-director" ||
          msg.source === "marimowiz-director") &&
        msg.type === "ready"
      ) {
        setIframeReady(true);
        sendThemeToIframe();
        syncDirectorAt(currentMs, false, true);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [currentMs, sendThemeToIframe, syncDirectorAt]);

  useEffect(() => {
    if (iframeReady) {
      sendThemeToIframe();
    }
  }, [iframeReady, hostThemeVars, sendThemeToIframe]);

  // Playback loop: drives off <audio> when audioUrl is present, or virtual clock fallback when silent
  useEffect(() => {
    if (!playing) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastFrameTsRef.current = null;
      return;
    }

    const tick = (now: number) => {
      if (audioUrl && audioRef.current) {
        const ms = Math.round(audioRef.current.currentTime * 1000);
        setCurrentMs(ms);
        syncDirectorAt(ms, true);
        if (audioRef.current.ended) {
          setPlaying(false);
          return;
        }
      } else {
        const dt =
          lastFrameTsRef.current !== null ? now - lastFrameTsRef.current : 0;
        lastFrameTsRef.current = now;
        setCurrentMs((prev) => {
          const next = prev + dt;
          if (next >= totalDurationMs) {
            syncDirectorAt(totalDurationMs, true);
            setPlaying(false);
            return totalDurationMs;
          }
          syncDirectorAt(next, true);
          return next;
        });
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      lastFrameTsRef.current = null;
    };
  }, [playing, audioUrl, totalDurationMs, syncDirectorAt]);

  const togglePlay = async () => {
    if (playing) {
      setPlaying(false);
      audioRef.current?.pause();
      return;
    }

    // Restart from 0 if at end
    if (currentMs >= totalDurationMs - 150) {
      setCurrentMs(0);
      prevTimeMsRef.current = 0;
      if (audioRef.current) audioRef.current.currentTime = 0;
      syncDirectorAt(0, false, true);
    }

    if (audioUrl && audioRef.current) {
      try {
        await audioRef.current.play();
        setPlaying(true);
      } catch {
        // Autoplay policy or missing audio; fall back to silent clock
        setPlaying(true);
      }
    } else {
      setPlaying(true);
    }
  };

  const handleScrub = (nextMs: number) => {
    const clamped = Math.max(0, Math.min(nextMs, totalDurationMs));
    setCurrentMs(clamped);
    if (audioUrl && audioRef.current) {
      audioRef.current.currentTime = clamped / 1000;
    }
    syncDirectorAt(clamped, false, true);
  };

  const activeCaption = useMemo(
    () => (captionsOn ? findActiveCaption(currentMs, deck.captions || []) : null),
    [captionsOn, currentMs, deck.captions]
  );

  const currentDirectorState = useMemo(
    () => resolveStateAt(currentMs, sortedCues),
    [currentMs, sortedCues]
  );

  const progressPct =
    totalDurationMs > 0
      ? Math.min(100, Math.max(0, (currentMs / totalDurationMs) * 100))
      : 0;

  return (
    <div className={`player-root ${className || ""}`}>
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const dur = (e.currentTarget.duration || 0) * 1000;
            if (Number.isFinite(dur) && dur > 0) setAudioDurationMs(Math.round(dur));
          }}
          onEnded={() => setPlaying(false)}
        />
      )}

      <div className="player-stage">
        {iframeSrc ? (
          <iframe
            ref={iframeRef}
            src={iframeSrc}
            title={deck.title || "Marimo Lesson"}
            className="player-iframe"
            onLoad={() => {
              sendThemeToIframe();
              syncDirectorAt(currentMs, false, true);
            }}
          />
        ) : (
          <div className="player-fallback">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 15 }}>
                {deck.title || "Interactive Lesson"}
              </h2>
              <span className="pill-badge emerald">
                Slide {currentDirectorState.slide + 1}
                {currentDirectorState.highlight
                  ? ` · ${currentDirectorState.highlight}`
                  : ""}
              </span>
            </div>

            {marimoWarning && (
              <div className="fallback-notice">{marimoWarning}</div>
            )}

            {fallbackNotebookCode ? (
              <pre className="fallback-code">{fallbackNotebookCode}</pre>
            ) : (
              <p style={{ color: "var(--mw-muted)", margin: 0 }}>
                Waiting for embedded Marimo runtime...
              </p>
            )}
          </div>
        )}

        {/* Closed Captions Floating Pill */}
        {captionsOn && activeCaption && (
          <div className="caption-pill" aria-live="polite">
            {activeCaption.text}
          </div>
        )}

        {/* Primary Sources Drawer */}
        {sourcesOpen && deck.primary_sources && deck.primary_sources.length > 0 && (
          <div className="sources-drawer" role="dialog" aria-label="Primary Sources">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <strong style={{ fontSize: 12.5 }}>
                Primary Sources ({deck.primary_sources.length})
              </strong>
              <button
                type="button"
                className="btn-ghost"
                style={{ height: 24, fontSize: 11 }}
                onClick={() => setSourcesOpen(false)}
              >
                Close
              </button>
            </div>
            {deck.primary_sources.map((src, i) => (
              <a
                key={`${src.url}-${i}`}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="source-item"
              >
                <div style={{ fontWeight: 600, fontSize: 12.5, color: "#6ee7b7" }}>
                  {src.title} ↗
                </div>
                <div style={{ fontSize: 11, color: "var(--mw-muted)" }}>
                  {src.author_or_org}
                </div>
                {src.note && (
                  <div style={{ fontSize: 11.5, marginTop: 3 }}>{src.note}</div>
                )}
              </a>
            ))}
          </div>
        )}
      </div>

      {/* Scrubbable Transport Controls with Cue Ticks & CC Toggle */}
      <div className="player-controls">
        <div className="scrub-track-wrap">
          <div className="scrub-track">
            <div className="scrub-fill" style={{ width: `${progressPct}%` }} />
            {sortedCues.map((cue, idx) => {
              const leftPct =
                totalDurationMs > 0
                  ? Math.min(100, Math.max(0, (cue.at_ms / totalDurationMs) * 100))
                  : 0;
              const kindClass =
                cue.type === "slide"
                  ? "slide"
                  : cue.type === "set_value" || cue.type === "click"
                    ? "widget"
                    : "";
              return (
                <span
                  key={`${cue.type}-${cue.at_ms}-${idx}`}
                  className={`scrub-tick ${kindClass}`}
                  style={{ left: `${leftPct}%` }}
                  title={`${cue.type}: ${cue.target} (${formatMs(cue.at_ms)})`}
                />
              );
            })}
          </div>
          <input
            type="range"
            className="scrub-range"
            min={0}
            max={totalDurationMs}
            step={50}
            value={Math.round(currentMs)}
            onChange={(e) => handleScrub(Number(e.target.value))}
            aria-label="Lesson timeline scrubber"
          />
        </div>

        <div className="transport-row">
          <div className="transport-left">
            <button
              type="button"
              className="btn-primary"
              style={{ height: 28, padding: "0 10px" }}
              onClick={() => void togglePlay()}
            >
              {playing ? "❚❚ Pause" : "▶ Play"}
            </button>
            <span className="timecode">
              {formatMs(currentMs)} / {formatMs(totalDurationMs)}
            </span>
            {!audioUrl && (
              <span className="pill-badge" title="Silent timer mode (add ElevenLabs key for voiceover)">
                Silent
              </span>
            )}
          </div>

          <div className="transport-right">
            {deck.primary_sources && deck.primary_sources.length > 0 && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setSourcesOpen((v) => !v)}
              >
                Sources ({deck.primary_sources.length})
              </button>
            )}
            <button
              type="button"
              className="btn-ghost"
              style={
                captionsOn
                  ? { borderColor: "var(--mw-accent)", color: "#6ee7b7" }
                  : undefined
              }
              onClick={() => setCaptionsOn((v) => !v)}
              aria-pressed={captionsOn}
              title="Toggle Closed Captions"
            >
              CC
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
