import type {
  CaptionChunk,
  CueEvent,
  DeckJson,
  ResolvedDirectorState,
} from "./types";

/**
 * Deterministically sorts cues by ascending `at_ms`, preserving original order
 * for cues sharing the same timestamp.
 */
export function sortCues(cues: readonly CueEvent[] | null | undefined): CueEvent[] {
  if (!cues || cues.length === 0) return [];
  return cues
    .map((cue, index) => ({ cue, index }))
    .sort((a, b) => {
      const diff = a.cue.at_ms - b.cue.at_ms;
      return diff !== 0 ? diff : a.index - b.index;
    })
    .map((entry) => entry.cue);
}

/**
 * Pure, deterministic state resolver for any timestamp `timeMs`.
 * Replays every cue with `at_ms <= timeMs` so forward and backward scrubbing
 * always converge to the exact same slide, highlight, and widget values.
 *
 * Transient `click` cues intentionally do NOT alter persistent state here;
 * they are fired forward-only via `findForwardClickCues`.
 */
export function resolveStateAt(
  timeMs: number,
  cues: readonly CueEvent[] | null | undefined
): ResolvedDirectorState {
  const safeTime = Number.isFinite(timeMs) ? Math.max(0, timeMs) : 0;
  const ordered = sortCues(cues);

  let slide: number | null = null;
  let highlight: string | null = null;
  const widgets: Record<string, string | number | boolean> = {};

  for (let i = 0; i < ordered.length; i += 1) {
    const cue = ordered[i];
    if (!cue || !Number.isFinite(cue.at_ms) || cue.at_ms > safeTime) {
      if (cue && Number.isFinite(cue.at_ms) && cue.at_ms > safeTime) {
        break;
      }
      continue;
    }

    switch (cue.type) {
      case "slide": {
        const parsed = Number(cue.target);
        if (Number.isFinite(parsed)) {
          slide = Math.max(0, Math.floor(parsed));
        }
        break;
      }
      case "highlight": {
        const target = typeof cue.target === "string" ? cue.target.trim() : "";
        highlight = !target || target.toLowerCase() === "none" ? null : target;
        break;
      }
      case "set_value": {
        if (typeof cue.target === "string" && cue.target.trim()) {
          widgets[cue.target.trim()] =
            cue.value !== undefined ? cue.value : "";
        }
        break;
      }
      case "click": {
        // Click cues are transient forward-only triggers, never persistent state.
        break;
      }
    }
  }

  return { slide, highlight, widgets };
}

/**
 * Returns `click` cues crossed strictly while advancing forward during playback.
 * Never returns cues on backward scrubs, pauses, or stationary frames.
 */
export function findForwardClickCues(
  prevTimeMs: number,
  nextTimeMs: number,
  cues: readonly CueEvent[] | null | undefined
): CueEvent[] {
  if (!Number.isFinite(prevTimeMs) || !Number.isFinite(nextTimeMs)) return [];
  if (nextTimeMs <= prevTimeMs) return [];

  const ordered = sortCues(cues);
  const triggered: CueEvent[] = [];

  for (let i = 0; i < ordered.length; i += 1) {
    const cue = ordered[i];
    if (
      cue.type === "click" &&
      Number.isFinite(cue.at_ms) &&
      cue.at_ms > prevTimeMs &&
      cue.at_ms <= nextTimeMs
    ) {
      triggered.push(cue);
    }
  }

  return triggered;
}

/**
 * Finds the active closed-caption chunk at `timeMs`.
 * When multiple chunks overlap at a boundary, prefers the most recently started chunk.
 */
export function findActiveCaption(
  timeMs: number,
  captions: readonly CaptionChunk[] | null | undefined
): CaptionChunk | null {
  if (!captions || captions.length === 0) return null;
  const safeTime = Number.isFinite(timeMs) ? Math.max(0, timeMs) : 0;

  let match: CaptionChunk | null = null;
  for (let i = 0; i < captions.length; i += 1) {
    const chunk = captions[i];
    if (
      !chunk ||
      !Number.isFinite(chunk.start_ms) ||
      !Number.isFinite(chunk.end_ms)
    ) {
      continue;
    }
    if (safeTime >= chunk.start_ms && safeTime <= chunk.end_ms) {
      if (!match || chunk.start_ms >= match.start_ms) {
        match = chunk;
      }
    }
  }

  return match;
}

/**
 * Formats milliseconds as compact `m:ss` (e.g., `0:00`, `0:42`, `1:55`).
 */
export function formatMs(ms: number): string {
  const safeMs = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  const totalSeconds = Math.floor(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
}

/**
 * Shallow-compares two resolved director states so we only post `applyState`
 * to the iframe when something actually changed.
 */
export function areDirectorStatesEqual(
  a: ResolvedDirectorState | null,
  b: ResolvedDirectorState | null
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.slide !== b.slide || a.highlight !== b.highlight) return false;

  const aKeys = Object.keys(a.widgets);
  const bKeys = Object.keys(b.widgets);
  if (aKeys.length !== bKeys.length) return false;

  for (let i = 0; i < aKeys.length; i += 1) {
    const key = aKeys[i];
    if (a.widgets[key] !== b.widgets[key]) return false;
  }

  return true;
}

/**
 * Resolves a safe positive timeline duration in milliseconds from media metadata,
 * deck duration, cue timestamps, or caption bounds.
 */
export function resolveEffectiveDurationMs(
  deck: Pick<DeckJson, "duration_ms" | "cues" | "captions">,
  mediaDurationMs?: number | null
): number {
  let maxMs = 0;

  if (typeof mediaDurationMs === "number" && Number.isFinite(mediaDurationMs) && mediaDurationMs > 0) {
    maxMs = Math.max(maxMs, mediaDurationMs);
  }
  if (typeof deck.duration_ms === "number" && Number.isFinite(deck.duration_ms) && deck.duration_ms > 0) {
    maxMs = Math.max(maxMs, deck.duration_ms);
  }
  if (Array.isArray(deck.cues)) {
    for (let i = 0; i < deck.cues.length; i += 1) {
      const t = deck.cues[i]?.at_ms;
      if (typeof t === "number" && Number.isFinite(t)) {
        maxMs = Math.max(maxMs, t + 1500);
      }
    }
  }
  if (Array.isArray(deck.captions)) {
    for (let i = 0; i < deck.captions.length; i += 1) {
      const end = deck.captions[i]?.end_ms;
      if (typeof end === "number" && Number.isFinite(end)) {
        maxMs = Math.max(maxMs, end);
      }
    }
  }

  return Math.max(1000, Math.round(maxMs));
}
