"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  areDirectorStatesEqual,
  findActiveCaption,
  findForwardClickCues,
  formatMs,
  resolveEffectiveDurationMs,
  resolveStateAt,
  sortCues,
} from "./resolveState";
import type {
  CueEvent,
  DirectorApplyStateMessage,
  DirectorThemeMessage,
  LessonMode,
  LessonPlayerProps,
  ResolvedDirectorState,
} from "./types";

const DEFAULT_THEME_VARS: Record<string, string> = {
  "--sm-bg": "#0b1117",
  "--sm-surface": "#111a23",
  "--sm-text": "#edf4f7",
  "--sm-muted": "#869eb0",
  "--sm-border": "#1e2d3b",
  "--sm-accent": "#34d399",
  "--sm-gold": "#a1a8b3",
  "--sm-font-sans":
    'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  "--sm-font-mono":
    'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
};

const PLAYBACK_RATES = [1, 1.25, 1.5] as const;
const FRAME_INTERVAL_MS = 33; // ~30fps UI & cue tick cadence

const PLAYER_SCOPED_CSS = `
.mw-player {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 420px;
  background: var(--sm-bg, #0b1117);
  color: var(--sm-text, #edf4f7);
  font-family: var(--sm-font-sans, ui-sans-serif, system-ui, sans-serif);
  border: 1px solid var(--sm-border, #1e2d3b);
  border-radius: 12px;
  overflow: hidden;
  box-sizing: border-box;
  position: relative;
}
.mw-player *,
.mw-player *::before,
.mw-player *::after {
  box-sizing: border-box;
}
.mw-player-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 44px;
  padding: 6px 12px;
  background: var(--sm-surface, #111a23);
  border-bottom: 1px solid var(--sm-border, #1e2d3b);
  flex-shrink: 0;
}
.mw-player-topbar-left,
.mw-player-topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.mw-player-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 9999px;
  border: 1px solid var(--sm-border, #1e2d3b);
  background: var(--sm-bg, #0b1117);
  color: var(--sm-muted, #869eb0);
  font-family: var(--sm-font-mono, monospace);
  font-size: 11px;
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mw-player-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background: var(--sm-accent, #34d399);
  flex-shrink: 0;
}
.mw-player-publish-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--sm-border, #1e2d3b);
  background: transparent;
  color: var(--sm-text, #edf4f7);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
  white-space: nowrap;
}
.mw-player-publish-btn:hover {
  border-color: var(--sm-accent, #34d399);
  color: var(--sm-accent, #34d399);
  background: rgba(52, 211, 153, 0.08);
}
.mw-player-stage {
  position: relative;
  flex: 1 1 auto;
  min-height: 300px;
  background: var(--sm-bg, #0b1117);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.mw-player-iframe {
  width: 100%;
  height: 100%;
  flex: 1 1 auto;
  border: 0;
  display: block;
  background: var(--sm-bg, #0b1117);
}
.mw-player-caption-wrap {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 14px;
  display: flex;
  justify-content: center;
  padding: 0 14px;
  pointer-events: none;
  z-index: 20;
}
.mw-player-caption-pill {
  max-width: min(92%, 600px);
  padding: 7px 14px;
  border-radius: 10px;
  background: rgba(5, 10, 15, 0.88);
  border: 1px solid var(--sm-border, #1e2d3b);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  color: var(--sm-text, #edf4f7);
  font-size: 13.5px;
  line-height: 1.45;
  text-align: center;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
}
.mw-player-transport {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 14px 12px;
  background: var(--sm-surface, #111a23);
  border-top: 1px solid var(--sm-border, #1e2d3b);
  flex-shrink: 0;
  z-index: 25;
}
.mw-player-rail-wrap {
  position: relative;
  height: 22px;
  display: flex;
  align-items: center;
  cursor: pointer;
  touch-action: none;
  user-select: none;
  outline: none;
}
.mw-player-rail-wrap:focus-visible .mw-player-rail-track {
  box-shadow: 0 0 0 2px var(--sm-accent, #34d399);
}
.mw-player-rail-track {
  position: relative;
  width: 100%;
  height: 5px;
  border-radius: 9999px;
  background: rgba(134, 158, 176, 0.22);
  overflow: visible;
}
.mw-player-rail-fill {
  position: absolute;
  top: 0;
  left: 0;
  bottom: 0;
  border-radius: 9999px;
  background: var(--sm-accent, #34d399);
  pointer-events: none;
}
.mw-player-rail-thumb {
  position: absolute;
  top: 50%;
  width: 13px;
  height: 13px;
  border-radius: 9999px;
  background: var(--sm-text, #edf4f7);
  border: 2px solid var(--sm-accent, #34d399);
  transform: translate(-50%, -50%);
  pointer-events: none;
  box-shadow: 0 0 0 2px rgba(5, 10, 15, 0.65);
}
.mw-player-cue-tick {
  position: absolute;
  top: 50%;
  width: 2px;
  border-radius: 9999px;
  transform: translate(-50%, -50%);
  pointer-events: none;
  opacity: 0.92;
}
.mw-player-cue-tick--slide {
  height: 14px;
  background: var(--sm-gold, #a1a8b3);
}
.mw-player-cue-tick--action {
  height: 10px;
  background: var(--sm-accent, #34d399);
}
.mw-player-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: nowrap;
}
.mw-player-controls-group {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.mw-player-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 34px;
  height: 34px;
  padding: 0 8px;
  border-radius: 8px;
  border: 1px solid var(--sm-border, #1e2d3b);
  background: var(--sm-bg, #0b1117);
  color: var(--sm-text, #edf4f7);
  font-family: var(--sm-font-mono, monospace);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
  white-space: nowrap;
}
.mw-player-btn:hover {
  border-color: var(--sm-accent, #34d399);
  color: var(--sm-accent, #34d399);
}
.mw-player-btn--primary {
  background: var(--sm-accent, #34d399);
  border-color: var(--sm-accent, #34d399);
  color: #050a0f;
  min-width: 38px;
}
.mw-player-btn--primary:hover {
  background: #4ade80;
  border-color: #4ade80;
  color: #050a0f;
}
.mw-player-btn--active {
  border-color: var(--sm-accent, #34d399);
  background: rgba(52, 211, 153, 0.14);
  color: var(--sm-accent, #34d399);
}
.mw-player-time {
  font-family: var(--sm-font-mono, monospace);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--sm-muted, #869eb0);
  padding: 0 4px;
  white-space: nowrap;
}
.mw-player-fallback {
  flex: 1 1 auto;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: var(--sm-bg, #0b1117);
}
.mw-player-fallback-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.mw-player-fallback-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.mw-player-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid var(--sm-border, #1e2d3b);
  background: var(--sm-surface, #111a23);
  color: var(--sm-muted, #869eb0);
  font-family: var(--sm-font-mono, monospace);
  font-size: 11px;
}
.mw-player-chip--accent {
  border-color: rgba(52, 211, 153, 0.45);
  color: var(--sm-accent, #34d399);
}
.mw-player-chip--gold {
  border-color: rgba(251, 191, 36, 0.45);
  color: var(--sm-gold, #a1a8b3);
}
.mw-player-cell {
  border: 1px solid var(--sm-border, #1e2d3b);
  border-radius: 10px;
  background: var(--sm-surface, #111a23);
  overflow: hidden;
  transition: box-shadow 180ms ease, border-color 180ms ease;
}
.mw-player-cell--highlighted {
  border-color: var(--sm-accent, #34d399);
  box-shadow: 0 0 0 2px var(--sm-accent, #34d399), 0 0 0 5px rgba(52, 211, 153, 0.2);
}
.mw-player-cell-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  border-bottom: 1px solid var(--sm-border, #1e2d3b);
  font-family: var(--sm-font-mono, monospace);
  font-size: 11px;
  color: var(--sm-muted, #869eb0);
}
.mw-player-cell-md {
  padding: 12px 14px;
  font-size: 14px;
  line-height: 1.55;
  color: var(--sm-text, #edf4f7);
  white-space: pre-wrap;
}
.mw-player-cell-code {
  margin: 0;
  padding: 12px 14px;
  overflow-x: auto;
  font-family: var(--sm-font-mono, monospace);
  font-size: 12.5px;
  line-height: 1.55;
  color: #cfe4f0;
  background: rgba(5, 10, 15, 0.45);
}
.mw-player-center-msg {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px;
  text-align: center;
  color: var(--sm-muted, #869eb0);
  font-size: 13px;
}
@media (max-width: 639px) {
  .mw-player {
    border-radius: 10px;
  }
  .mw-player-transport {
    position: sticky;
    bottom: 0;
    padding: 8px 10px calc(10px + env(safe-area-inset-bottom, 0px));
  }
  .mw-player-btn {
    min-width: 44px;
    height: 44px;
    padding: 0 10px;
    font-size: 13px;
  }
  .mw-player-btn--primary {
    min-width: 44px;
  }
  .mw-player-rail-wrap {
    height: 30px;
  }
  .mw-player-rail-thumb {
    width: 16px;
    height: 16px;
  }
  .mw-player-time {
    font-size: 11px;
  }
}
`;

interface ParsedFallbackCell {
  id: string;
  index: number;
  title: string;
  markdownPreview: string | null;
  code: string;
}

function normalizeWasmUrls(rawBaseUrl: string): { indexUrl: string; baseHref: string } {
  const trimmed = rawBaseUrl.trim();
  if (/\.html?(?:[?#].*)?$/i.test(trimmed)) {
    const baseHref = trimmed.replace(/\/[^/?#]+(?:[?#].*)?$/, "/");
    return { indexUrl: trimmed, baseHref };
  }
  const withSlash = trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
  return { indexUrl: `${withSlash}index.html`, baseHref: withSlash };
}

function injectBaseHref(html: string, baseHref: string): string {
  const escaped = baseHref.replace(/"/g, "&quot;");
  const baseTag = `<base href="${escaped}" />`;

  if (/<base\s[^>]*href=/i.test(html)) {
    return html.replace(/<base\s[^>]*>/i, baseTag);
  }
  if (/<head(\s[^>]*)?>/i.test(html)) {
    return html.replace(/<head(\s[^>]*)?>/i, (match) => `${match}\n${baseTag}`);
  }
  return `<!doctype html><html><head>${baseTag}</head><body>${html}</body></html>`;
}

function parseFallbackNotebookCells(code: string): ParsedFallbackCell[] {
  const normalized = code.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const cellRegex = /^@app\.cell[^\n]*\n/gm;
  const matches: number[] = [];
  let m: RegExpExecArray | null;
  while ((m = cellRegex.exec(normalized)) !== null) {
    matches.push(m.index);
  }

  if (matches.length === 0) {
    return [
      {
        id: "cell_0",
        index: 0,
        title: "notebook.py",
        markdownPreview: null,
        code: normalized,
      },
    ];
  }

  const cells: ParsedFallbackCell[] = [];
  for (let i = 0; i < matches.length; i += 1) {
    const start = matches[i];
    const end = i + 1 < matches.length ? matches[i + 1] : normalized.length;
    const rawBlock = normalized.slice(start, end).trim();

    // Extract optional mo.md("""...""") preview text for cleaner slide presentation
    const mdMatch = rawBlock.match(/mo\.md\(\s*r?(?:"""([\s\S]*?)"""|'''([\s\S]*?)''')/);
    const mdRaw = mdMatch ? (mdMatch[1] ?? mdMatch[2] ?? "").trim() : null;
    const headingMatch = mdRaw ? mdRaw.match(/^#{1,3}\s+(.+)$/m) : null;
    const fnMatch = rawBlock.match(/def\s+([a-zA-Z0-9_]+)\s*\(/);
    const title = headingMatch
      ? headingMatch[1].trim()
      : fnMatch && fnMatch[1] !== "_"
        ? fnMatch[1]
        : `Cell ${i + 1}`;

    cells.push({
      id: `cell_${i}`,
      index: i,
      title,
      markdownPreview: mdRaw,
      code: rawBlock,
    });
  }

  return cells;
}

function modeLabel(mode: LessonMode): string {
  if (mode === "slides") return "Slides";
  if (mode === "app") return "App";
  return "Notebook";
}

function doesHighlightMatchCell(
  highlight: string | null,
  cell: ParsedFallbackCell
): boolean {
  if (!highlight) return false;
  const clean = highlight.trim().toLowerCase().replace(/^#/, "");
  if (!clean || clean === "none") return false;
  if (clean === cell.id.toLowerCase()) return true;
  if (clean === String(cell.index)) return true;
  if (clean === `cell-${cell.index}` || clean === `cell${cell.index}`) return true;
  return false;
}

export const LessonPlayer: React.FC<LessonPlayerProps> = ({
  iframeSrc,
  wasmBaseUrl,
  fallbackNotebookCode,
  audioUrl,
  deck,
  hostThemeVars,
  topBarLeft,
  topBarRight,
  onRequestPublish,
  className,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);

  const sortedCues = useMemo(() => sortCues(deck?.cues), [deck?.cues]);
  const captions = deck?.captions ?? [];

  const [isPlaying, setIsPlaying] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [mediaDurationMs, setMediaDurationMs] = useState<number | null>(null);
  const [audioFailed, setAudioFailed] = useState(false);
  const [rateIndex, setRateIndex] = useState(0);
  const [captionsEnabled, setCaptionsEnabled] = useState(
    () => (deck?.captions?.length ?? 0) > 0
  );
  const [wasmSrcDoc, setWasmSrcDoc] = useState<string | null>(null);
  const [wasmLoading, setWasmLoading] = useState(false);
  const [wasmError, setWasmError] = useState<string | null>(null);
  const [recentPulseClick, setRecentPulseClick] = useState<string | null>(null);

  const playbackRate = PLAYBACK_RATES[rateIndex];
  const useAudioClock = Boolean(audioUrl) && !audioFailed;

  const durationMs = useMemo(
    () => resolveEffectiveDurationMs(deck, mediaDurationMs),
    [deck, mediaDurationMs]
  );

  const mergedThemeVars = useMemo<Record<string, string>>(
    () => ({
      ...DEFAULT_THEME_VARS,
      ...(hostThemeVars ?? {}),
    }),
    [hostThemeVars]
  );

  const resolvedState = useMemo(
    () => resolveStateAt(currentTimeMs, sortedCues),
    [currentTimeMs, sortedCues]
  );

  const activeCaption = useMemo(
    () => (captionsEnabled ? findActiveCaption(currentTimeMs, captions) : null),
    [captionsEnabled, currentTimeMs, captions]
  );

  const fallbackCells = useMemo(
    () => (fallbackNotebookCode ? parseFallbackNotebookCells(fallbackNotebookCode) : []),
    [fallbackNotebookCode]
  );

  // Refs for deterministic rAF loop without re-subscribing listeners on every tick
  const lastTimeMsRef = useRef<number>(0);
  const lastPostedStateRef = useRef<ResolvedDirectorState | null>(null);
  const isPlayingRef = useRef<boolean>(false);
  const isScrubbingRef = useRef<boolean>(false);
  const playbackRateRef = useRef<number>(playbackRate);
  const durationMsRef = useRef<number>(durationMs);
  const currentTimeMsRef = useRef<number>(0);

  isPlayingRef.current = isPlaying;
  isScrubbingRef.current = isScrubbing;
  playbackRateRef.current = playbackRate;
  durationMsRef.current = durationMs;
  currentTimeMsRef.current = currentTimeMs;

  const postToIframe = useCallback(
    (payload: DirectorThemeMessage | DirectorApplyStateMessage) => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      try {
        win.postMessage(payload, "*");
      } catch {
        // Ignore cross-origin frame detachment errors
      }
    },
    []
  );

  const sendTheme = useCallback(() => {
    postToIframe({
      source: "socratic-player",
      type: "theme",
      vars: mergedThemeVars,
    });
  }, [mergedThemeVars, postToIframe]);

  const sendApplyState = useCallback(
    (state: ResolvedDirectorState, pulseClick: string | null) => {
      lastPostedStateRef.current = state;
      postToIframe({
        source: "socratic-player",
        type: "applyState",
        slide: state.slide,
        highlight: state.highlight,
        widgets: state.widgets,
        pulseClick,
      });

      if (pulseClick) {
        setRecentPulseClick(pulseClick);
      }
    },
    [postToIframe]
  );

  // Clear fallback pulse badge cleanly after animation
  useEffect(() => {
    if (!recentPulseClick) return;
    const timer = window.setTimeout(() => setRecentPulseClick(null), 900);
    return () => window.clearTimeout(timer);
  }, [recentPulseClick]);

  // Reset audio error state when audioUrl changes
  useEffect(() => {
    setAudioFailed(false);
    setMediaDurationMs(null);
  }, [audioUrl]);

  // Sync playbackRate to <audio>
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, audioUrl]);

  // Fetch WASM index.html & inject <base href> into srcdoc to bypass Supabase text/plain HTML restriction
  useEffect(() => {
    if (iframeSrc || !wasmBaseUrl) {
      setWasmSrcDoc(null);
      setWasmLoading(false);
      setWasmError(null);
      return;
    }

    const controller = new AbortController();
    const { indexUrl, baseHref } = normalizeWasmUrls(wasmBaseUrl);

    setWasmLoading(true);
    setWasmError(null);

    fetch(indexUrl, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return res.text();
      })
      .then((html) => {
        if (controller.signal.aborted) return;
        setWasmSrcDoc(injectBaseHref(html, baseHref));
        setWasmLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setWasmSrcDoc(null);
        setWasmLoading(false);
        setWasmError(err instanceof Error ? err.message : "Failed to load WASM deck");
      });

    return () => controller.abort();
  }, [iframeSrc, wasmBaseUrl]);

  // Listen for director-bridge.html ready handshake
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data;
      if (
        !data ||
        typeof data !== "object" ||
        (data.source !== "socratic-director" && data.source !== "marimowiz-director")
      ) {
        return;
      }
      if (data.type === "ready") {
        sendTheme();
        const stateNow = resolveStateAt(currentTimeMsRef.current, sortedCues);
        sendApplyState(stateNow, null);
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [sendApplyState, sendTheme, sortedCues]);

  // Push updated theme variables live whenever hostThemeVars change
  useEffect(() => {
    sendTheme();
  }, [sendTheme]);

  // Push initial state on deck / iframe source change
  useEffect(() => {
    const initial = resolveStateAt(currentTimeMsRef.current, sortedCues);
    sendApplyState(initial, null);
  }, [iframeSrc, wasmSrcDoc, sortedCues, sendApplyState]);

  // Core frame advancement handler (shared by audio clock and virtual clock)
  const handlePlaybackAdvance = useCallback(
    (nextMsRaw: number) => {
      const clampedMs = Math.max(0, Math.min(durationMsRef.current, nextMsRaw));
      const prevMs = lastTimeMsRef.current;

      setCurrentTimeMs(clampedMs);
      lastTimeMsRef.current = clampedMs;

      const nextState = resolveStateAt(clampedMs, sortedCues);
      const forwardClicks: CueEvent[] =
        isPlayingRef.current && !isScrubbingRef.current && clampedMs > prevMs
          ? findForwardClickCues(prevMs, clampedMs, sortedCues)
          : [];

      if (forwardClicks.length > 0) {
        for (let i = 0; i < forwardClicks.length; i += 1) {
          sendApplyState(nextState, forwardClicks[i].target);
        }
      } else if (!areDirectorStatesEqual(lastPostedStateRef.current, nextState)) {
        sendApplyState(nextState, null);
      }
    },
    [sendApplyState, sortedCues]
  );

  // Explicit user seek/scrub — ALWAYS deterministic, NEVER fires pulseClick
  const seekTo = useCallback(
    (targetMsRaw: number) => {
      const clampedMs = Math.max(0, Math.min(durationMsRef.current, targetMsRaw));
      lastTimeMsRef.current = clampedMs;
      currentTimeMsRef.current = clampedMs;
      setCurrentTimeMs(clampedMs);

      if (useAudioClock && audioRef.current) {
        try {
          audioRef.current.currentTime = clampedMs / 1000;
        } catch {
          // Audio element may not be seekable yet
        }
      }

      const state = resolveStateAt(clampedMs, sortedCues);
      sendApplyState(state, null);
    },
    [sendApplyState, sortedCues, useAudioClock]
  );

  // Playback loop (~30fps rAF for both audio clock and virtual clock fallback)
  useEffect(() => {
    if (!isPlaying) return;

    let rafId = 0;
    let lastRafNow = performance.now();
    let lastEmitNow = 0;

    const tick = (now: number) => {
      const dt = now - lastRafNow;
      lastRafNow = now;

      if (!isScrubbingRef.current) {
        if (useAudioClock && audioRef.current) {
          if (now - lastEmitNow >= FRAME_INTERVAL_MS) {
            lastEmitNow = now;
            handlePlaybackAdvance(audioRef.current.currentTime * 1000);
          }
        } else {
          const nextVirtualMs = currentTimeMsRef.current + dt * playbackRateRef.current;
          if (nextVirtualMs >= durationMsRef.current) {
            handlePlaybackAdvance(durationMsRef.current);
            setIsPlaying(false);
            return;
          }
          currentTimeMsRef.current = nextVirtualMs;
          if (now - lastEmitNow >= FRAME_INTERVAL_MS) {
            lastEmitNow = now;
            handlePlaybackAdvance(nextVirtualMs);
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, useAudioClock, handlePlaybackAdvance]);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      if (useAudioClock && audioRef.current) {
        audioRef.current.pause();
      }
      setIsPlaying(false);
      return;
    }

    // If at the end, restart cleanly from 0:00
    const startingFresh = currentTimeMsRef.current >= durationMsRef.current - 50;
    if (startingFresh) {
      seekTo(0);
      // Allow a cue at at_ms === 0 to pulse if user starts from 0
      lastTimeMsRef.current = -1;
    }

    if (useAudioClock && audioRef.current) {
      audioRef.current.playbackRate = playbackRateRef.current;
      audioRef.current
        .play()
        .then(() => {
          setIsPlaying(true);
        })
        .catch(() => {
          // Graceful fallback to virtual clock if browser blocks autoplay or audio fails
          setAudioFailed(true);
          setIsPlaying(true);
        });
    } else {
      setIsPlaying(true);
    }
  }, [isPlaying, seekTo, useAudioClock]);

  const skipBy = useCallback(
    (deltaMs: number) => {
      seekTo(currentTimeMsRef.current + deltaMs);
    },
    [seekTo]
  );

  const cycleRate = useCallback(() => {
    setRateIndex((prev) => (prev + 1) % PLAYBACK_RATES.length);
  }, []);

  // Pointer scrubbing on the timeline rail
  const computeMsFromClientX = useCallback((clientX: number): number => {
    const rail = railRef.current;
    if (!rail) return currentTimeMsRef.current;
    const rect = rail.getBoundingClientRect();
    if (rect.width <= 0) return currentTimeMsRef.current;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return ratio * durationMsRef.current;
  }, []);

  const handleRailPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      isScrubbingRef.current = true;
      setIsScrubbing(true);
      seekTo(computeMsFromClientX(e.clientX));
    },
    [computeMsFromClientX, seekTo]
  );

  const handleRailPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isScrubbingRef.current) return;
      seekTo(computeMsFromClientX(e.clientX));
    },
    [computeMsFromClientX, seekTo]
  );

  const handleRailPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      isScrubbingRef.current = false;
      setIsScrubbing(false);
    },
    []
  );

  const handleRailKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        skipBy(-5000);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        skipBy(5000);
      } else if (e.key === "Home") {
        e.preventDefault();
        seekTo(0);
      } else if (e.key === "End") {
        e.preventDefault();
        seekTo(durationMsRef.current);
      } else if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        togglePlay();
      }
    },
    [seekTo, skipBy, togglePlay]
  );

  const progressPct = Math.max(0, Math.min(100, (currentTimeMs / durationMs) * 100));
  const showTopBar = Boolean(
    topBarLeft || topBarRight || onRequestPublish || deck?.title
  );

  const widgetEntries = Object.entries(resolvedState.widgets);

  const activeSlideIndex = resolvedState.slide ?? 0;
  const visibleFallbackCells = useMemo(() => {
    if (fallbackCells.length === 0) return [];
    if (deck.mode === "slides") {
      const clampedIdx = Math.max(0, Math.min(fallbackCells.length - 1, activeSlideIndex));
      return [fallbackCells[clampedIdx]];
    }
    return fallbackCells;
  }, [activeSlideIndex, deck.mode, fallbackCells]);

  const containerStyle = useMemo(
    () => mergedThemeVars as React.CSSProperties,
    [mergedThemeVars]
  );

  return (
    <div
      className={className ? `mw-player ${className}` : "mw-player"}
      style={containerStyle}
      data-testid="marimowiz-lesson-player"
    >
      <style>{PLAYER_SCOPED_CSS}</style>

      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setMediaDurationMs(Math.round(dur * 1000));
            }
          }}
          onTimeUpdate={(e) => {
            if (!isScrubbingRef.current) {
              handlePlaybackAdvance(e.currentTarget.currentTime * 1000);
            }
          }}
          onEnded={() => {
            handlePlaybackAdvance(durationMsRef.current);
            setIsPlaying(false);
          }}
          onPause={() => setIsPlaying(false)}
          onPlay={() => setIsPlaying(true)}
          onError={() => {
            setAudioFailed(true);
          }}
          style={{ display: "none" }}
        />
      )}

      {showTopBar && (
        <div className="mw-player-topbar">
          <div className="mw-player-topbar-left">{topBarLeft}</div>

          <div className="mw-player-status-pill" aria-live="off">
            <span className="mw-player-status-dot" />
            <span>
              {modeLabel(deck.mode)} · {formatMs(currentTimeMs)} / {formatMs(durationMs)}
            </span>
          </div>

          <div className="mw-player-topbar-right">
            {onRequestPublish && (
              <button
                type="button"
                className="mw-player-publish-btn"
                onClick={onRequestPublish}
              >
                <span aria-hidden="true">↑</span>
                <span>Publish</span>
              </button>
            )}
            {topBarRight}
          </div>
        </div>
      )}

      <div className="mw-player-stage">
        {iframeSrc ? (
          <iframe
            ref={iframeRef}
            className="mw-player-iframe"
            src={iframeSrc}
            title={deck.title || "Interactive Marimo Lesson"}
            allow="clipboard-read; clipboard-write"
          />
        ) : wasmBaseUrl && wasmLoading ? (
          <div className="mw-player-center-msg">
            <span>Loading interactive Marimo WASM runtime…</span>
          </div>
        ) : wasmBaseUrl && wasmSrcDoc ? (
          <iframe
            ref={iframeRef}
            className="mw-player-iframe"
            srcDoc={wasmSrcDoc}
            title={deck.title || "Interactive Marimo WASM Lesson"}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-downloads"
            allow="clipboard-read; clipboard-write"
          />
        ) : fallbackCells.length > 0 ? (
          <div className="mw-player-fallback" data-testid="lesson-player-fallback">
            <div className="mw-player-fallback-header">
              <div className="mw-player-fallback-chips">
                <span className="mw-player-chip mw-player-chip--gold">
                  {deck.mode === "slides"
                    ? `Slide ${Math.min(activeSlideIndex + 1, fallbackCells.length)} / ${fallbackCells.length}`
                    : `${fallbackCells.length} Cells`}
                </span>
                {resolvedState.highlight && (
                  <span className="mw-player-chip mw-player-chip--accent">
                    Focus: {resolvedState.highlight}
                  </span>
                )}
                {widgetEntries.map(([key, val]) => (
                  <span key={key} className="mw-player-chip mw-player-chip--accent">
                    {key} = {String(val)}
                  </span>
                ))}
                {recentPulseClick && (
                  <span className="mw-player-chip mw-player-chip--gold">
                    ● Click: {recentPulseClick}
                  </span>
                )}
              </div>
              {wasmError && (
                <span className="mw-player-chip">Preview mode (WASM unavailable)</span>
              )}
            </div>

            {visibleFallbackCells.map((cell) => {
              const highlighted = doesHighlightMatchCell(resolvedState.highlight, cell);
              return (
                <div
                  key={cell.id}
                  className={
                    highlighted
                      ? "mw-player-cell mw-player-cell--highlighted"
                      : "mw-player-cell"
                  }
                  data-cell-id={cell.id}
                >
                  <div className="mw-player-cell-head">
                    <span>{cell.title}</span>
                    <span>{cell.id}</span>
                  </div>
                  {cell.markdownPreview && (
                    <div className="mw-player-cell-md">{cell.markdownPreview}</div>
                  )}
                  <pre className="mw-player-cell-code">
                    <code>{cell.code}</code>
                  </pre>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mw-player-center-msg">
            <strong>{deck.title || "MarimoWiz Lesson"}</strong>
            <span>
              {wasmError
                ? `Unable to load WASM deck (${wasmError}).`
                : `Slide ${activeSlideIndex + 1} · Ready to play.`}
            </span>
          </div>
        )}

        {activeCaption && (
          <div className="mw-player-caption-wrap" aria-live="polite">
            <div className="mw-player-caption-pill">{activeCaption.text}</div>
          </div>
        )}
      </div>

      <div className="mw-player-transport">
        <div
          ref={railRef}
          className="mw-player-rail-wrap"
          role="slider"
          tabIndex={0}
          aria-label="Lesson timeline scrubber"
          aria-valuemin={0}
          aria-valuemax={durationMs}
          aria-valuenow={Math.round(currentTimeMs)}
          aria-valuetext={`${formatMs(currentTimeMs)} of ${formatMs(durationMs)}`}
          onPointerDown={handleRailPointerDown}
          onPointerMove={handleRailPointerMove}
          onPointerUp={handleRailPointerUp}
          onPointerCancel={handleRailPointerUp}
          onKeyDown={handleRailKeyDown}
        >
          <div className="mw-player-rail-track">
            <div
              className="mw-player-rail-fill"
              style={{ width: `${progressPct}%` }}
            />
            {sortedCues.map((cue, idx) => {
              const pct = Math.max(0, Math.min(100, (cue.at_ms / durationMs) * 100));
              const isSlide = cue.type === "slide";
              return (
                <span
                  key={`${cue.at_ms}-${cue.type}-${cue.target}-${idx}`}
                  className={
                    isSlide
                      ? "mw-player-cue-tick mw-player-cue-tick--slide"
                      : "mw-player-cue-tick mw-player-cue-tick--action"
                  }
                  style={{ left: `${pct}%` }}
                  title={`${formatMs(cue.at_ms)} · ${cue.type}: ${cue.target}`}
                />
              );
            })}
            <div
              className="mw-player-rail-thumb"
              style={{ left: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="mw-player-controls">
          <div className="mw-player-controls-group">
            <button
              type="button"
              className="mw-player-btn mw-player-btn--primary"
              onClick={togglePlay}
              aria-label={isPlaying ? "Pause lesson" : "Play lesson"}
            >
              {isPlaying ? (
                <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <rect x="3" y="2.5" width="3.5" height="11" rx="1" />
                  <rect x="9.5" y="2.5" width="3.5" height="11" rx="1" />
                </svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path d="M4 2.75a.75.75 0 0 1 1.14-.64l8.25 5.25a.75.75 0 0 1 0 1.28l-8.25 5.25A.75.75 0 0 1 4 13.25V2.75Z" />
                </svg>
              )}
            </button>

            <button
              type="button"
              className="mw-player-btn"
              onClick={() => skipBy(-5000)}
              aria-label="Rewind 5 seconds"
            >
              -5s
            </button>

            <button
              type="button"
              className="mw-player-btn"
              onClick={() => skipBy(5000)}
              aria-label="Forward 5 seconds"
            >
              +5s
            </button>

            <span className="mw-player-time">
              {formatMs(currentTimeMs)} / {formatMs(durationMs)}
            </span>
          </div>

          <div className="mw-player-controls-group">
            <button
              type="button"
              className="mw-player-btn"
              onClick={cycleRate}
              aria-label={`Playback speed ${playbackRate}x`}
              title="Toggle playback speed"
            >
              {playbackRate}x
            </button>

            <button
              type="button"
              className={
                captionsEnabled
                  ? "mw-player-btn mw-player-btn--active"
                  : "mw-player-btn"
              }
              onClick={() => setCaptionsEnabled((v) => !v)}
              aria-pressed={captionsEnabled}
              aria-label={captionsEnabled ? "Hide captions" : "Show captions"}
              title={
                captions.length > 0
                  ? "Toggle closed captions"
                  : "No captions in this deck"
              }
            >
              CC
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
