import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  AppConfig,
  AuthState,
  CachedNarration,
  DeckJson,
  LessonMeta,
  PrimarySource,
  PublicAuthState,
  PublicConfigSummary,
  SocraticQuestion,
  SocraticResponse,
  WasmUploadFile,
} from "./types.js";

function readEnvFallback(): Record<string, string> {
  const candidates = [
    process.env.MARIMOWIZ_ENV_FILE,
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", ".env.local"),
    path.resolve(process.cwd(), ".env.local"),
  ].filter(Boolean) as string[];

  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const out: Record<string, string> = {};
      for (const raw of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith("#")) continue;
        const eq = line.indexOf("=");
        if (eq === -1) continue;
        const k = line.slice(0, eq).trim();
        let v = line.slice(eq + 1).trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
          v = v.slice(1, -1);
        }
        if (v) out[k] = v;
      }
      return out;
    } catch {
      // ignore unreadable env file
    }
  }
  return {};
}

export const DEFAULT_HUB_URL =
  process.env.MARIMOWIZ_HUB_URL?.replace(/\/+$/, "") || "http://localhost:3000";
export const DEFAULT_VOICE_ID =
  process.env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM";
export const DEFAULT_MAX_CHARS_BUDGET =
  Number(process.env.ELEVENLABS_MAX_CHARS_BUDGET) > 0
    ? Math.floor(Number(process.env.ELEVENLABS_MAX_CHARS_BUDGET))
    : 25_000;

export function getMarimoWizHome(): string {
  const raw = process.env.MARIMOWIZ_HOME || path.join(os.homedir(), ".marimowiz");
  return path.resolve(raw);
}

export function getAuthPath(): string {
  return path.join(getMarimoWizHome(), "auth.json");
}

export function getConfigPath(): string {
  return path.join(getMarimoWizHome(), "config.json");
}

export function getSessionsDir(): string {
  return path.join(getMarimoWizHome(), "sessions");
}

export function getAudioCacheDir(): string {
  return path.join(getMarimoWizHome(), "cache", "_audio");
}

export function getLessonCacheDir(slug: string): string {
  const safe = sanitizeSlug(slug);
  return path.join(getMarimoWizHome(), "cache", safe);
}

export function getLessonWasmDir(slug: string): string {
  return path.join(getLessonCacheDir(slug), "wasm");
}

export function sanitizeSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  if (!cleaned || cleaned === "." || cleaned === "..") {
    throw new Error(`Invalid lesson slug: "${raw}"`);
  }
  return cleaned;
}

export function sanitizeSessionId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 80);
  if (!cleaned) {
    throw new Error(`Invalid session_id: "${raw}"`);
  }
  return cleaned;
}

function ensureDir(dirPath: string, mode = 0o700): void {
  fs.mkdirSync(dirPath, { recursive: true, mode });
}

function writePrivateJson(filePath: string, data: unknown): void {
  ensureDir(path.dirname(filePath), 0o700);
  const serialized = JSON.stringify(data, null, 2) + "\n";
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, serialized, { encoding: "utf8", mode: 0o600 });
  fs.chmodSync(tmpPath, 0o600);
  fs.renameSync(tmpPath, filePath);
  fs.chmodSync(filePath, 0o600);
}

function readJsonIfExists<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function ensureBaseDirs(): void {
  ensureDir(getMarimoWizHome(), 0o700);
  ensureDir(getSessionsDir(), 0o700);
  ensureDir(getAudioCacheDir(), 0o755);
}

// ---------------------------------------------------------------------------
// Auth (~/.marimowiz/auth.json, 0600)
// ---------------------------------------------------------------------------

export function loadAuth(): AuthState | null {
  const data = readJsonIfExists<AuthState>(getAuthPath());
  if (!data || !data.token || !data.username) return null;
  return {
    hub_url: (data.hub_url || DEFAULT_HUB_URL).replace(/\/+$/, ""),
    token: data.token,
    username: data.username,
    avatar_url: data.avatar_url ?? null,
    is_verified: Boolean(data.is_verified),
  };
}

export function saveAuth(auth: AuthState): void {
  writePrivateJson(getAuthPath(), {
    hub_url: auth.hub_url.replace(/\/+$/, ""),
    token: auth.token,
    username: auth.username,
    avatar_url: auth.avatar_url ?? null,
    is_verified: Boolean(auth.is_verified),
  });
}

export function clearAuth(): void {
  const p = getAuthPath();
  if (fs.existsSync(p)) {
    fs.unlinkSync(p);
  }
}

export function getPublicAuthState(): PublicAuthState {
  const auth = loadAuth();
  const cfg = loadConfig();
  if (!auth) {
    return {
      logged_in: false,
      hub_url: cfg.hub_url,
    };
  }
  return {
    logged_in: true,
    hub_url: auth.hub_url || cfg.hub_url,
    username: auth.username,
    avatar_url: auth.avatar_url,
    is_verified: auth.is_verified,
  };
}

export function getEffectiveHubUrl(): string {
  if (process.env.MARIMOWIZ_HUB_URL) {
    return process.env.MARIMOWIZ_HUB_URL.replace(/\/+$/, "");
  }
  const auth = loadAuth();
  if (auth?.hub_url) return auth.hub_url.replace(/\/+$/, "");
  const cfg = loadConfig();
  return (cfg.hub_url || DEFAULT_HUB_URL).replace(/\/+$/, "");
}

// ---------------------------------------------------------------------------
// Config (~/.marimowiz/config.json, 0600)
// ---------------------------------------------------------------------------

export function loadConfig(): AppConfig {
  const raw = readJsonIfExists<Partial<AppConfig>>(getConfigPath()) || {};
  const dotenv = readEnvFallback();
  const envBudget = Number(
    process.env.ELEVENLABS_MAX_CHARS_BUDGET || dotenv.ELEVENLABS_MAX_CHARS_BUDGET
  );
  return {
    hub_url: (raw.hub_url || process.env.MARIMOWIZ_HUB_URL || dotenv.NEXT_PUBLIC_APP_URL || DEFAULT_HUB_URL).replace(/\/+$/, ""),
    elevenlabs_api_key:
      process.env.ELEVENLABS_API_KEY ||
      dotenv.ELEVENLABS_API_KEY ||
      raw.elevenlabs_api_key ||
      "",
    voice_id:
      process.env.ELEVENLABS_VOICE_ID ||
      dotenv.ELEVENLABS_VOICE_ID ||
      raw.voice_id ||
      DEFAULT_VOICE_ID,
    max_chars_budget:
      typeof raw.max_chars_budget === "number" && raw.max_chars_budget > 0
        ? Math.floor(raw.max_chars_budget)
        : envBudget > 0
          ? Math.floor(envBudget)
          : DEFAULT_MAX_CHARS_BUDGET,
    chars_used:
      typeof raw.chars_used === "number" && raw.chars_used >= 0
        ? Math.floor(raw.chars_used)
        : 0,
  };
}

export function saveConfig(partial: Partial<AppConfig>): AppConfig {
  const current = loadConfig();
  const next: AppConfig = {
    hub_url: (partial.hub_url ?? current.hub_url).replace(/\/+$/, ""),
    elevenlabs_api_key:
      partial.elevenlabs_api_key !== undefined
        ? partial.elevenlabs_api_key.trim()
        : current.elevenlabs_api_key,
    voice_id:
      partial.voice_id && partial.voice_id.trim()
        ? partial.voice_id.trim()
        : current.voice_id,
    max_chars_budget:
      typeof partial.max_chars_budget === "number" &&
      partial.max_chars_budget > 0
        ? Math.floor(partial.max_chars_budget)
        : current.max_chars_budget,
    chars_used:
      typeof partial.chars_used === "number" && partial.chars_used >= 0
        ? Math.floor(partial.chars_used)
        : current.chars_used,
  };
  writePrivateJson(getConfigPath(), next);
  return next;
}

export function getPublicConfigSummary(cfg = loadConfig()): PublicConfigSummary {
  const key = cfg.elevenlabs_api_key || "";
  const masked =
    key.length > 8
      ? `${key.slice(0, 4)}••••${key.slice(-4)}`
      : key.length > 0
        ? "••••••••"
        : "";
  return {
    hub_url: cfg.hub_url,
    has_api_key: key.length > 0,
    masked_api_key: masked,
    voice_id: cfg.voice_id,
    max_chars_budget: cfg.max_chars_budget,
    chars_used: cfg.chars_used,
  };
}

// ---------------------------------------------------------------------------
// Strict Local-Only Socratic Sessions (~/.marimowiz/sessions/<id>.local.json)
// NEVER uploaded, NEVER read by build_lesson / prepare_publish / confirm_publish.
// ---------------------------------------------------------------------------

interface LocalSessionRecord {
  session_id: string;
  updated_at: string;
  rounds: Array<{
    round: number;
    submitted_at: string;
    ready_to_build: boolean;
    questions: SocraticQuestion[];
    responses: SocraticResponse[];
  }>;
}

export function appendLocalSessionRound(
  sessionId: string,
  round: number,
  questions: SocraticQuestion[],
  responses: SocraticResponse[],
  readyToBuild: boolean
): string {
  const safeId = sanitizeSessionId(sessionId);
  const filePath = path.join(getSessionsDir(), `${safeId}.local.json`);
  const existing = readJsonIfExists<LocalSessionRecord>(filePath) || {
    session_id: safeId,
    updated_at: new Date().toISOString(),
    rounds: [],
  };

  const sanitizedQuestions = sanitizeSocraticQuestions(questions, round);
  const filteredRounds = existing.rounds.filter((r) => r.round !== round);
  filteredRounds.push({
    round,
    submitted_at: new Date().toISOString(),
    ready_to_build: readyToBuild,
    questions: sanitizedQuestions,
    responses: responses.map((r) =>
      r.status === "refused"
        ? { id: String(r.id), status: "refused" as const }
        : {
            id: String(r.id),
            status: "answered" as const,
            value: r.value,
          }
    ),
  });
  filteredRounds.sort((a, b) => a.round - b.round);

  const next: LocalSessionRecord = {
    session_id: safeId,
    updated_at: new Date().toISOString(),
    rounds: filteredRounds,
  };
  writePrivateJson(filePath, next);
  return filePath;
}

// ---------------------------------------------------------------------------
// Strict Privacy Allowlist for Publishable Socratic Questions & Primary Sources
// ---------------------------------------------------------------------------

const VALID_KINDS = new Set(["scale", "choice", "short_text", "code_predict"]);

export function sanitizeSocraticQuestions(
  rawList: unknown,
  defaultRound?: number
): SocraticQuestion[] {
  if (!Array.isArray(rawList)) return [];
  const out: SocraticQuestion[] = [];
  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i] as Record<string, unknown> | null;
    if (!item || typeof item !== "object") continue;
    const id =
      typeof item.id === "string" && item.id.trim()
        ? item.id.trim()
        : `q${i + 1}`;
    const prompt = typeof item.prompt === "string" ? item.prompt.trim() : "";
    if (!prompt) continue;

    const kindRaw = typeof item.kind === "string" ? item.kind : "short_text";
    const kind = (
      VALID_KINDS.has(kindRaw) ? kindRaw : "short_text"
    ) as SocraticQuestion["kind"];

    // STRICT ALLOWLIST: only pedagogical question metadata, NEVER answers/values/notes
    const clean: SocraticQuestion = {
      id,
      prompt,
      kind,
    };

    if (typeof item.round === "number" && Number.isFinite(item.round)) {
      clean.round = Math.max(1, Math.floor(item.round));
    } else if (typeof defaultRound === "number") {
      clean.round = defaultRound;
    }

    if (Array.isArray(item.options)) {
      const opts = item.options
        .filter((o): o is string => typeof o === "string" && o.trim().length > 0)
        .map((o) => o.trim());
      if (opts.length > 0) clean.options = opts;
    }

    if (
      Array.isArray(item.scale_labels) &&
      item.scale_labels.length === 2 &&
      typeof item.scale_labels[0] === "string" &&
      typeof item.scale_labels[1] === "string"
    ) {
      clean.scale_labels = [
        item.scale_labels[0].trim(),
        item.scale_labels[1].trim(),
      ];
    }

    if (typeof item.hint === "string" && item.hint.trim()) {
      clean.hint = item.hint.trim();
    }

    out.push(clean);
  }
  return out;
}

export function sanitizePrimarySources(rawList: unknown): PrimarySource[] {
  if (!Array.isArray(rawList)) return [];
  const out: PrimarySource[] = [];
  for (const raw of rawList) {
    const item = raw as Record<string, unknown> | null;
    if (!item || typeof item !== "object") continue;
    const title = typeof item.title === "string" ? item.title.trim() : "";
    const author_or_org =
      typeof item.author_or_org === "string" ? item.author_or_org.trim() : "";
    const url = typeof item.url === "string" ? item.url.trim() : "";
    if (!title || !url) continue;
    const source: PrimarySource = {
      title,
      author_or_org: author_or_org || "Primary Source",
      url,
    };
    if (typeof item.note === "string" && item.note.trim()) {
      source.note = item.note.trim();
    }
    out.push(source);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Audio SHA-256 Cache (~/.marimowiz/cache/_audio/<sha256>.json)
// ---------------------------------------------------------------------------

export function readAudioCache(hash: string): CachedNarration | null {
  const safeHash = hash.replace(/[^a-f0-9]/gi, "");
  if (!safeHash) return null;
  return readJsonIfExists<CachedNarration>(
    path.join(getAudioCacheDir(), `${safeHash}.json`)
  );
}

export function writeAudioCache(entry: CachedNarration): void {
  ensureDir(getAudioCacheDir(), 0o755);
  const safeHash = entry.hash.replace(/[^a-f0-9]/gi, "");
  const filePath = path.join(getAudioCacheDir(), `${safeHash}.json`);
  fs.writeFileSync(filePath, JSON.stringify(entry), "utf8");
}

// ---------------------------------------------------------------------------
// Lesson Cache (~/.marimowiz/cache/<slug>/)
// ---------------------------------------------------------------------------

export function writeLessonCache(params: {
  slug: string;
  meta: LessonMeta;
  notebookCode: string;
  deck: DeckJson;
  audioBuffer?: Buffer | null;
}): string {
  const dir = getLessonCacheDir(params.slug);
  ensureDir(dir, 0o755);

  // 100% pure Marimo code
  fs.writeFileSync(path.join(dir, "notebook.py"), params.notebookCode, "utf8");

  // Re-sanitize deck.json before writing
  const sanitizedDeck: DeckJson = {
    version: params.deck.version ?? 1,
    title: params.deck.title ?? params.meta.title,
    mode: params.deck.mode,
    duration_ms: params.deck.duration_ms,
    cues: params.deck.cues,
    captions: params.deck.captions,
    socratic_questions: sanitizeSocraticQuestions(params.deck.socratic_questions),
    primary_sources: sanitizePrimarySources(params.deck.primary_sources),
  };
  fs.writeFileSync(
    path.join(dir, "deck.json"),
    JSON.stringify(sanitizedDeck, null, 2) + "\n",
    "utf8"
  );

  fs.writeFileSync(
    path.join(dir, "meta.json"),
    JSON.stringify(params.meta, null, 2) + "\n",
    "utf8"
  );

  const audioPath = path.join(dir, "audio.mp3");
  if (params.audioBuffer && params.audioBuffer.length > 0) {
    fs.writeFileSync(audioPath, params.audioBuffer);
  } else if (params.audioBuffer === null && fs.existsSync(audioPath)) {
    fs.unlinkSync(audioPath);
  }

  return dir;
}

export function readLessonMeta(slug: string): LessonMeta | null {
  return readJsonIfExists<LessonMeta>(
    path.join(getLessonCacheDir(slug), "meta.json")
  );
}

export function readLessonDeck(slug: string): DeckJson | null {
  return readJsonIfExists<DeckJson>(
    path.join(getLessonCacheDir(slug), "deck.json")
  );
}

export function writeLessonDeck(slug: string, deck: DeckJson): void {
  const dir = getLessonCacheDir(slug);
  ensureDir(dir, 0o755);
  fs.writeFileSync(
    path.join(dir, "deck.json"),
    JSON.stringify(deck, null, 2) + "\n",
    "utf8"
  );
}

export function readLessonNotebook(slug: string): string | null {
  const p = path.join(getLessonCacheDir(slug), "notebook.py");
  if (!fs.existsSync(p)) return null;
  return fs.readFileSync(p, "utf8");
}

export function getLessonNotebookPath(slug: string): string {
  return path.join(getLessonCacheDir(slug), "notebook.py");
}

export function hasLessonAudio(slug: string): boolean {
  const p = path.join(getLessonCacheDir(slug), "audio.mp3");
  return fs.existsSync(p) && fs.statSync(p).size > 0;
}

export function readLessonAudioBase64(slug: string): string | null {
  const p = path.join(getLessonCacheDir(slug), "audio.mp3");
  if (!fs.existsSync(p)) return null;
  const buf = fs.readFileSync(p);
  if (buf.length === 0) return null;
  return buf.toString("base64");
}

function guessContentType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case ".html":
      return "text/html; charset=utf-8";
    case ".js":
    case ".mjs":
      return "application/javascript; charset=utf-8";
    case ".css":
      return "text/css; charset=utf-8";
    case ".json":
      return "application/json; charset=utf-8";
    case ".wasm":
      return "application/wasm";
    case ".svg":
      return "image/svg+xml";
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".woff2":
      return "font/woff2";
    case ".woff":
      return "font/woff";
    case ".ttf":
      return "font/ttf";
    case ".ico":
      return "image/x-icon";
    case ".txt":
    case ".py":
      return "text/plain; charset=utf-8";
    default:
      return "application/octet-stream";
  }
}

export function collectWasmFiles(slug: string): WasmUploadFile[] {
  const wasmRoot = getLessonWasmDir(slug);
  if (!fs.existsSync(wasmRoot)) return [];

  const files: WasmUploadFile[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        const relPath = path.relative(wasmRoot, fullPath).split(path.sep).join("/");
        const buf = fs.readFileSync(fullPath);
        files.push({
          path: relPath,
          content_base64: buf.toString("base64"),
          content_type: guessContentType(fullPath),
        });
      }
    }
  };
  walk(wasmRoot);
  return files;
}
