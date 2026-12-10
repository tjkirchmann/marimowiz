import crypto from "node:crypto";
import type { CachedNarration, CaptionChunk, CueEvent } from "./types.js";
import {
  loadConfig,
  readAudioCache,
  saveConfig,
  writeAudioCache,
} from "./storage.js";

const MARKER_REGEX = /\[\[(slide|highlight|click|set):([^\]]+)\]\]/g;
const PRIMARY_MODEL_ID = "eleven_turbo_v2_5";
const FALLBACK_MODEL_ID = "eleven_multilingual_v2";

export interface ParsedMarker {
  kind: "slide" | "highlight" | "click" | "set";
  rawArg: string;
  charIndex: number;
}

export interface ParsedScript {
  cleanText: string;
  markers: ParsedMarker[];
}

export interface CompiledNarration {
  cleanText: string;
  audioBuffer: Buffer | null;
  durationMs: number;
  cues: CueEvent[];
  captions: CaptionChunk[];
  source: "elevenlabs" | "cache" | "silent-fallback";
  charsBilled: number;
  modelId: string;
  voiceId: string;
}

/**
 * Strips [[slide:...]], [[highlight:...]], [[click:...]], [[set:k=v]] markers
 * from narration_script while tracking exact character offsets in the resulting cleanText.
 */
export function parseNarrationScript(script: string): ParsedScript {
  const markers: ParsedMarker[] = [];
  let clean = "";
  let lastIdx = 0;

  const appendSegment = (segment: string) => {
    // Normalize runs of whitespace into a single space while preserving exact boundaries
    const normalized = segment.replace(/\s+/g, " ");
    if (!normalized) return;
    if (clean.length === 0) {
      clean += normalized.replace(/^ /, "");
    } else if (clean.endsWith(" ") && normalized.startsWith(" ")) {
      clean += normalized.slice(1);
    } else {
      clean += normalized;
    }
  };

  MARKER_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = MARKER_REGEX.exec(script)) !== null) {
    const before = script.slice(lastIdx, match.index);
    appendSegment(before);
    const kind = match[1] as ParsedMarker["kind"];
    const rawArg = match[2].trim();
    markers.push({
      kind,
      rawArg,
      charIndex: clean.length,
    });
    lastIdx = match.index + match[0].length;
  }

  appendSegment(script.slice(lastIdx));
  clean = clean.trimEnd();

  // Clamp marker indices within clean text bounds
  for (const m of markers) {
    if (m.charIndex > clean.length) {
      m.charIndex = clean.length;
    }
  }

  return { cleanText: clean, markers };
}

function parseCueValue(raw: string): string | number | boolean {
  const trimmed = raw.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) return num;
  }
  return trimmed;
}

export function mapMarkersToCues(
  markers: ParsedMarker[],
  charStartMs: number[],
  durationMs: number
): CueEvent[] {
  const cues: CueEvent[] = [];

  for (const marker of markers) {
    let atMs = 0;
    if (charStartMs.length > 0) {
      if (marker.charIndex >= charStartMs.length) {
        atMs = Math.round(durationMs);
      } else {
        const idx = Math.max(0, Math.min(marker.charIndex, charStartMs.length - 1));
        atMs = Math.round(charStartMs[idx]);
      }
    }

    if (marker.kind === "set") {
      const eqIdx = marker.rawArg.indexOf("=");
      if (eqIdx === -1) {
        cues.push({
          at_ms: atMs,
          type: "set_value",
          target: marker.rawArg.trim(),
          value: "",
        });
      } else {
        const target = marker.rawArg.slice(0, eqIdx).trim();
        const rawVal = marker.rawArg.slice(eqIdx + 1).trim();
        cues.push({
          at_ms: atMs,
          type: "set_value",
          target,
          value: parseCueValue(rawVal),
        });
      }
    } else if (marker.kind === "slide") {
      cues.push({
        at_ms: atMs,
        type: "slide",
        target: marker.rawArg,
      });
    } else if (marker.kind === "highlight") {
      cues.push({
        at_ms: atMs,
        type: "highlight",
        target: marker.rawArg,
      });
    } else if (marker.kind === "click") {
      cues.push({
        at_ms: atMs,
        type: "click",
        target: marker.rawArg,
      });
    }
  }

  cues.sort((a, b) => a.at_ms - b.at_ms);
  return cues;
}

interface TimedWord {
  text: string;
  startMs: number;
  endMs: number;
}

/**
 * Groups character-level alignments into words, then bundles into 6-10 word
 * closed-caption chunks or breaks naturally on sentence punctuation (. ? ! ;).
 */
export function buildCaptionsFromAlignment(
  characters: string[],
  charStartMs: number[],
  charEndMs: number[]
): CaptionChunk[] {
  const len = Math.min(characters.length, charStartMs.length, charEndMs.length);
  if (len === 0) return [];

  const words: TimedWord[] = [];
  let currentText = "";
  let wordStart = 0;
  let wordEnd = 0;

  const flushWord = () => {
    const trimmed = currentText.trim();
    if (trimmed.length > 0) {
      words.push({
        text: trimmed,
        startMs: Math.round(wordStart),
        endMs: Math.round(Math.max(wordEnd, wordStart + 40)),
      });
    }
    currentText = "";
  };

  for (let i = 0; i < len; i++) {
    const ch = characters[i];
    if (/\s/.test(ch)) {
      flushWord();
    } else {
      if (currentText.length === 0) {
        wordStart = charStartMs[i];
      }
      currentText += ch;
      wordEnd = charEndMs[i];
    }
  }
  flushWord();

  if (words.length === 0) return [];

  const captions: CaptionChunk[] = [];
  let bucket: TimedWord[] = [];

  const flushBucket = () => {
    if (bucket.length === 0) return;
    captions.push({
      start_ms: bucket[0].startMs,
      end_ms: bucket[bucket.length - 1].endMs,
      text: bucket.map((w) => w.text).join(" "),
    });
    bucket = [];
  };

  for (const word of words) {
    bucket.push(word);
    const endsSentence = /[.?!;]["')\]»]*$/.test(word.text);
    const endsClause = /[,:]["')\]»]*$/.test(word.text);

    if (endsSentence) {
      flushBucket();
    } else if (bucket.length >= 10) {
      flushBucket();
    } else if (bucket.length >= 6 && endsClause) {
      flushBucket();
    }
  }
  flushBucket();

  return captions;
}

/**
 * Deterministic ~150 WPM silent-timer fallback when no ElevenLabs API key is set.
 * ~400ms/word average (~65ms/char) with natural punctuation pauses so cue timing
 * and closed captions remain smooth and predictable offline.
 */
export function buildSilentTiming(cleanText: string): {
  characters: string[];
  charStartMs: number[];
  charEndMs: number[];
  durationMs: number;
} {
  const characters = Array.from(cleanText);
  const charStartMs: number[] = [];
  const charEndMs: number[] = [];

  if (characters.length === 0) {
    return { characters: [], charStartMs: [], charEndMs: [], durationMs: 0 };
  }

  // Calibrate per-character duration against ~150 WPM (400ms/word)
  const wordCount = cleanText.split(/\s+/).filter(Boolean).length;
  const targetTotalMs = Math.max(2000, Math.round((wordCount / 150) * 60_000));

  // Assign relative weights per character
  const weights = characters.map((ch) => {
    if (/[.?!]/.test(ch)) return 6.0;
    if (/[,;:]/.test(ch)) return 3.2;
    if (/\s/.test(ch)) return 1.1;
    return 1.0;
  });
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;
  const msPerWeight = targetTotalMs / totalWeight;

  let cursor = 0;
  for (let i = 0; i < characters.length; i++) {
    const start = cursor;
    const dur = weights[i] * msPerWeight;
    const end = start + dur;
    charStartMs.push(Math.round(start));
    charEndMs.push(Math.round(end));
    cursor = end;
  }

  return {
    characters,
    charStartMs,
    charEndMs,
    durationMs: Math.round(cursor),
  };
}

interface RawElevenLabsAlignment {
  characters?: string[];
  character_start_times_seconds?: number[];
  character_end_times_seconds?: number[];
  char_start_times_ms?: number[];
  char_durations_ms?: number[];
}

interface RawElevenLabsResponse {
  audio_base64?: string;
  alignment?: RawElevenLabsAlignment | null;
  normalized_alignment?: RawElevenLabsAlignment | null;
}

function normalizeElevenLabsAlignment(
  raw: RawElevenLabsAlignment | null | undefined,
  fallbackText: string
): {
  characters: string[];
  charStartMs: number[];
  charEndMs: number[];
  durationMs: number;
} {
  if (!raw || !Array.isArray(raw.characters) || raw.characters.length === 0) {
    return buildSilentTiming(fallbackText);
  }

  const characters = raw.characters;
  let charStartMs: number[] = [];
  let charEndMs: number[] = [];

  if (Array.isArray(raw.character_start_times_seconds)) {
    charStartMs = raw.character_start_times_seconds.map((s) =>
      Math.round((Number(s) || 0) * 1000)
    );
    if (Array.isArray(raw.character_end_times_seconds)) {
      charEndMs = raw.character_end_times_seconds.map((s) =>
        Math.round((Number(s) || 0) * 1000)
      );
    } else {
      charEndMs = charStartMs.map((ms, idx) =>
        idx + 1 < charStartMs.length ? charStartMs[idx + 1] : ms + 80
      );
    }
  } else if (Array.isArray(raw.char_start_times_ms)) {
    charStartMs = raw.char_start_times_ms.map((ms) => Math.round(Number(ms) || 0));
    if (Array.isArray(raw.char_durations_ms)) {
      charEndMs = charStartMs.map(
        (start, idx) => start + Math.round(Number(raw.char_durations_ms?.[idx]) || 50)
      );
    } else {
      charEndMs = charStartMs.map((ms, idx) =>
        idx + 1 < charStartMs.length ? charStartMs[idx + 1] : ms + 80
      );
    }
  } else {
    return buildSilentTiming(fallbackText);
  }

  const durationMs =
    charEndMs.length > 0
      ? Math.max(charEndMs[charEndMs.length - 1], charStartMs[charStartMs.length - 1] || 0)
      : 0;

  return { characters, charStartMs, charEndMs, durationMs };
}

function hashNarrationKey(
  voiceId: string,
  modelId: string,
  cleanText: string
): string {
  return crypto
    .createHash("sha256")
    .update(`${voiceId}:${modelId}:${cleanText}`, "utf8")
    .digest("hex");
}

async function callElevenLabsWithTimestamps(params: {
  apiKey: string;
  voiceId: string;
  modelId: string;
  cleanText: string;
}): Promise<RawElevenLabsResponse> {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(
    params.voiceId
  )}/with-timestamps`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": params.apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      text: params.cleanText,
      model_id: params.modelId,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    const err = new Error(
      `ElevenLabs API error (${res.status}) for model ${params.modelId}: ${errText.slice(0, 300)}`
    ) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return (await res.json()) as RawElevenLabsResponse;
}

/**
 * Compiles narration_script with inline cue markers into audio.mp3 + CueEvent[] + CaptionChunk[].
 * Uses SHA-256 local cache ($0 re-runs), enforces local character budget guard,
 * calls ElevenLabs /with-timestamps (eleven_turbo_v2_5 -> eleven_multilingual_v2 fallback),
 * and falls back cleanly to a deterministic ~150 WPM silent timer if no API key is configured.
 */
export async function compileNarration(
  narrationScript: string,
  options?: { voiceId?: string; forceSilent?: boolean }
): Promise<CompiledNarration> {
  const { cleanText, markers } = parseNarrationScript(narrationScript || "");
  const cfg = loadConfig();
  const voiceId = options?.voiceId || cfg.voice_id;

  if (!cleanText) {
    const cues = mapMarkersToCues(markers, [], 0);
    return {
      cleanText: "",
      audioBuffer: null,
      durationMs: 0,
      cues,
      captions: [],
      source: "silent-fallback",
      charsBilled: 0,
      modelId: "silent",
      voiceId,
    };
  }

  const useSilent =
    Boolean(options?.forceSilent) ||
    process.env.MARIMOWIZ_SILENT_MODE === "1" ||
    !cfg.elevenlabs_api_key;

  if (useSilent) {
    const timing = buildSilentTiming(cleanText);
    const cues = mapMarkersToCues(markers, timing.charStartMs, timing.durationMs);
    const captions = buildCaptionsFromAlignment(
      timing.characters,
      timing.charStartMs,
      timing.charEndMs
    );
    return {
      cleanText,
      audioBuffer: null,
      durationMs: timing.durationMs,
      cues,
      captions,
      source: "silent-fallback",
      charsBilled: 0,
      modelId: "silent-150wpm",
      voiceId,
    };
  }

  // 1. Check SHA-256 audio cache for primary & fallback models ($0 re-runs)
  for (const modelCandidate of [PRIMARY_MODEL_ID, FALLBACK_MODEL_ID]) {
    const cacheHash = hashNarrationKey(voiceId, modelCandidate, cleanText);
    const cached = readAudioCache(cacheHash);
    if (cached && cached.audio_base64) {
      const cues = mapMarkersToCues(
        markers,
        cached.char_start_ms,
        cached.duration_ms
      );
      const captions = buildCaptionsFromAlignment(
        cached.characters,
        cached.char_start_ms,
        cached.char_end_ms
      );
      return {
        cleanText,
        audioBuffer: Buffer.from(cached.audio_base64, "base64"),
        durationMs: cached.duration_ms,
        cues,
        captions,
        source: "cache",
        charsBilled: 0,
        modelId: cached.model_id,
        voiceId: cached.voice_id,
      };
    }
  }

  // 2. Enforce local character budget guard before hitting ElevenLabs
  const projectedChars = cfg.chars_used + cleanText.length;
  if (projectedChars > cfg.max_chars_budget) {
    throw new Error(
      `Local ElevenLabs character budget exceeded (${cfg.chars_used} used + ${cleanText.length} needed > ${cfg.max_chars_budget} cap). ` +
        `Increase max_chars_budget in the MarimoWiz avatar menu or clear the API key to run in silent-timer mode.`
    );
  }

  // 3. Call ElevenLabs /with-timestamps (eleven_turbo_v2_5 with eleven_multilingual_v2 fallback)
  let modelUsed = PRIMARY_MODEL_ID;
  let response: RawElevenLabsResponse;
  try {
    response = await callElevenLabsWithTimestamps({
      apiKey: cfg.elevenlabs_api_key,
      voiceId,
      modelId: PRIMARY_MODEL_ID,
      cleanText,
    });
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 400 || status === 404 || status === 422) {
      modelUsed = FALLBACK_MODEL_ID;
      response = await callElevenLabsWithTimestamps({
        apiKey: cfg.elevenlabs_api_key,
        voiceId,
        modelId: FALLBACK_MODEL_ID,
        cleanText,
      });
    } else {
      throw err;
    }
  }

  if (!response.audio_base64) {
    throw new Error("ElevenLabs /with-timestamps returned empty audio_base64");
  }

  const rawAlign = response.alignment ?? response.normalized_alignment;
  const alignment = normalizeElevenLabsAlignment(rawAlign, cleanText);

  // 4. Persist to SHA-256 audio cache & update local char budget counter
  const hash = hashNarrationKey(voiceId, modelUsed, cleanText);
  const cacheEntry: CachedNarration = {
    hash,
    voice_id: voiceId,
    model_id: modelUsed,
    clean_text: cleanText,
    audio_base64: response.audio_base64,
    duration_ms: alignment.durationMs,
    characters: alignment.characters,
    char_start_ms: alignment.charStartMs,
    char_end_ms: alignment.charEndMs,
    created_at: new Date().toISOString(),
  };
  writeAudioCache(cacheEntry);

  saveConfig({ chars_used: cfg.chars_used + cleanText.length });

  const cues = mapMarkersToCues(
    markers,
    alignment.charStartMs,
    alignment.durationMs
  );
  const captions = buildCaptionsFromAlignment(
    alignment.characters,
    alignment.charStartMs,
    alignment.charEndMs
  );

  return {
    cleanText,
    audioBuffer: Buffer.from(response.audio_base64, "base64"),
    durationMs: alignment.durationMs,
    cues,
    captions,
    source: "elevenlabs",
    charsBilled: cleanText.length,
    modelId: modelUsed,
    voiceId,
  };
}
