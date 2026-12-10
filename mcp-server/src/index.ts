#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { CompanionServer, readUiBundleHtml } from "./companion-server.js";
import {
  cleanupAllMarimoProcesses,
  openInBrowser,
  openVanillaMarimo,
  prepareWasmExport,
  startEmbeddedMarimo,
} from "./marimo.js";
import { compileNarration } from "./narration.js";
import {
  appendLocalSessionRound,
  clearAuth,
  collectWasmFiles,
  ensureBaseDirs,
  getEffectiveHubUrl,
  getLessonCacheDir,
  getPublicConfigSummary,
  hasLessonAudio,
  loadAuth,
  readLessonAudioBase64,
  readLessonDeck,
  readLessonMeta,
  readLessonNotebook,
  sanitizePrimarySources,
  sanitizeSessionId,
  sanitizeSlug,
  sanitizeSocraticQuestions,
  saveAuth,
  saveConfig,
  writeLessonCache,
  writeLessonDeck,
} from "./storage.js";
import type {
  DeckJson,
  LessonMode,
  LessonRecord,
  SocraticQuestion,
  SocraticResponse,
  SocraticSubmission,
} from "./types.js";

const APP_RESOURCE_URI = "ui://marimowiz/app.html";
const APP_MIME_TYPE = "text/html;profile=mcp-app";

// ---------------------------------------------------------------------------
// Pending Blocking Socratic Promises keyed by `${session_id}:${round}`
// ---------------------------------------------------------------------------

interface PendingSocraticWaiter {
  sessionId: string;
  round: number;
  questions: SocraticQuestion[];
  resolve: (submission: SocraticSubmission) => void;
  reject: (err: Error) => void;
}

const pendingSocraticWaiters = new Map<string, PendingSocraticWaiter>();
const sessionHistoryMap = new Map<
  string,
  Array<{
    round: number;
    questions: SocraticQuestion[];
    responses: SocraticResponse[];
  }>
>();

function makeWaiterKey(sessionId: string, round: number): string {
  return `${sanitizeSessionId(sessionId)}:${round}`;
}

// ---------------------------------------------------------------------------
// Shared Core Tool Implementations (used by BOTH MCP tools & Companion HTTP)
// ---------------------------------------------------------------------------

const companion: CompanionServer = new CompanionServer(
  async (toolName, args): Promise<unknown> => {
  switch (toolName) {
    case "submit_socratic_answers":
      return handleSubmitSocraticAnswers(args);
    case "confirm_publish":
      return handleConfirmPublish(String(args.slug || ""));
    case "open_vanilla_marimo":
      return handleOpenVanillaMarimo(String(args.slug || ""));
    case "save_elevenlabs_config":
      return handleSaveElevenLabsConfig(args);
    case "prepare_publish":
      return handlePreparePublish(String(args.slug || ""));
    case "start_device_login":
      return handleDeviceLogin(undefined, args.hub_url ? String(args.hub_url) : undefined);
    case "sign_out":
      clearAuth();
      companion.updateState({ device_login_pending: null });
      return { ok: true, signed_out: true };
    case "close_publish_modal":
      companion.updateState({ publish_modal: null });
      return { ok: true };
    case "ui_initialize":
      companion.markMcpAppsConnected();
      return { ok: true, state: companion.getState() };
    default:
      throw new Error(`Unknown companion action: ${toolName}`);
  }
});

async function handleDeviceLogin(
  onProgress?: (message: string, step: number) => Promise<void>,
  explicitHubUrl?: string
): Promise<{
  status: "authenticated" | "timeout";
  username?: string;
  avatar_url?: string | null;
  is_verified?: boolean;
  hub_url: string;
  verify_url?: string;
  code?: string;
}> {
  const hubUrl = (explicitHubUrl || getEffectiveHubUrl()).replace(/\/+$/, "");

  const startRes = await fetch(`${hubUrl}/api/auth/device/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  if (!startRes.ok) {
    const text = await startRes.text().catch(() => "");
    throw new Error(
      `Failed to start device login at ${hubUrl}/api/auth/device/start (${startRes.status}): ${text.slice(0, 200)}`
    );
  }

  const startData = (await startRes.json()) as {
    code: string;
    secret: string;
    verify_url: string;
  };
  if (!startData.code || !startData.secret || !startData.verify_url) {
    throw new Error("Invalid response from /api/auth/device/start");
  }

  companion.updateState({
    device_login_pending: {
      code: startData.code,
      verify_url: startData.verify_url,
    },
  });

  if (process.env.MARIMOWIZ_NO_OPEN !== "1") {
    openInBrowser(startData.verify_url);
  }

  const deadline = Date.now() + 3 * 60_000; // up to 3 minutes
  let tick = 0;

  while (Date.now() < deadline) {
    tick++;
    if (onProgress) {
      await onProgress(
        `Waiting for GitHub approval at ${startData.verify_url} (code ${startData.code})...`,
        tick
      );
    }

    await new Promise((r) => setTimeout(r, 2000));

    try {
      const pollUrl = `${hubUrl}/api/auth/device/poll?code=${encodeURIComponent(
        startData.code
      )}&secret=${encodeURIComponent(startData.secret)}`;
      const pollRes = await fetch(pollUrl, { method: "GET" });
      if (!pollRes.ok) continue;

      const pollData = (await pollRes.json()) as {
        status: string;
        token?: string;
        username?: string;
        avatar_url?: string | null;
        is_verified?: boolean;
      };

      if (pollData.status === "approved" && pollData.token && pollData.username) {
        saveAuth({
          hub_url: hubUrl,
          token: pollData.token,
          username: pollData.username,
          avatar_url: pollData.avatar_url ?? null,
          is_verified: Boolean(pollData.is_verified),
        });
        saveConfig({ hub_url: hubUrl });
        companion.updateState({ device_login_pending: null });
        return {
          status: "authenticated",
          username: pollData.username,
          avatar_url: pollData.avatar_url ?? null,
          is_verified: Boolean(pollData.is_verified),
          hub_url: hubUrl,
        };
      }

      if (pollData.status === "expired") {
        break;
      }
    } catch {
      // Transient network hiccup; keep polling until deadline
    }
  }

  companion.updateState({ device_login_pending: null });
  return {
    status: "timeout",
    hub_url: hubUrl,
    verify_url: startData.verify_url,
    code: startData.code,
  };
}

function handleSubmitSocraticAnswers(args: Record<string, unknown>): {
  ok: true;
  session_id: string;
  round: number;
  resolved_waiter: boolean;
  saved_local_only: true;
} {
  const sessionId = sanitizeSessionId(String(args.session_id || "default"));
  const round = Math.max(1, Math.floor(Number(args.round) || 1));
  const readyToBuild = Boolean(args.ready_to_build);
  const rawResponses = Array.isArray(args.responses) ? args.responses : [];

  const responses: SocraticResponse[] = rawResponses.map((r) => {
    const item = r as Record<string, unknown>;
    const id = String(item.id || "");
    if (item.status === "refused") {
      return { id, status: "refused" };
    }
    return {
      id,
      status: "answered",
      value:
        typeof item.value === "string" ||
        typeof item.value === "number" ||
        typeof item.value === "boolean"
          ? item.value
          : "",
    };
  });

  const key = makeWaiterKey(sessionId, round);
  const waiter = pendingSocraticWaiters.get(key);
  const currentQuestions =
    waiter?.questions ?? companion.getState().socratic?.questions ?? [];

  // PRIVACY SPLIT: Raw pupil answers are written ONLY to ~/.marimowiz/sessions/<session_id>.local.json (0600)
  appendLocalSessionRound(
    sessionId,
    round,
    currentQuestions,
    responses,
    readyToBuild
  );

  // Record in-memory session history for surfing previous rounds in UI
  const history = sessionHistoryMap.get(sessionId) ?? [];
  const nextHistory = history.filter((h) => h.round !== round);
  nextHistory.push({
    round,
    questions: currentQuestions,
    responses,
  });
  nextHistory.sort((a, b) => a.round - b.round);
  sessionHistoryMap.set(sessionId, nextHistory);

  // Update companion UI state to reflect submission received
  const prevSocratic = companion.getState().socratic;
  if (prevSocratic && prevSocratic.session_id === sessionId) {
    companion.updateState({
      socratic: {
        ...prevSocratic,
        history: nextHistory,
        awaiting_submission: false,
      },
    });
  }

  let resolved = false;
  if (waiter) {
    pendingSocraticWaiters.delete(key);
    waiter.resolve({
      session_id: sessionId,
      round,
      ready_to_build: readyToBuild,
      responses,
    });
    resolved = true;
  }

  return {
    ok: true,
    session_id: sessionId,
    round,
    resolved_waiter: resolved,
    saved_local_only: true,
  };
}

async function handleOpenVanillaMarimo(slug: string): Promise<{
  url: string;
  port: number;
  notebook_path: string;
}> {
  const safe = sanitizeSlug(slug);
  return openVanillaMarimo(safe);
}

function handleSaveElevenLabsConfig(args: Record<string, unknown>) {
  const partial: {
    elevenlabs_api_key?: string;
    voice_id?: string;
    max_chars_budget?: number;
    hub_url?: string;
    chars_used?: number;
  } = {};

  if (typeof args.api_key === "string") {
    partial.elevenlabs_api_key = args.api_key;
  }
  if (typeof args.voice_id === "string" && args.voice_id.trim()) {
    partial.voice_id = args.voice_id.trim();
  }
  if (typeof args.max_chars_budget === "number" && args.max_chars_budget > 0) {
    partial.max_chars_budget = Math.floor(args.max_chars_budget);
  }
  if (typeof args.hub_url === "string" && args.hub_url.trim()) {
    partial.hub_url = args.hub_url.trim();
  }
  if (args.reset_chars_used === true) {
    partial.chars_used = 0;
  }

  const next = saveConfig(partial);
  companion.refreshMetaState();
  return {
    ok: true,
    config: getPublicConfigSummary(next),
  };
}

async function handlePreparePublish(slugRaw: string): Promise<{
  status: "awaiting_human_confirmation" | "auth_required";
  message: string;
  slug: string;
  wasm_ready?: boolean;
  wasm_warnings?: string[];
  socratic_question_count?: number;
  companion_url?: string;
}> {
  const slug = sanitizeSlug(slugRaw);
  const auth = loadAuth();
  if (!auth) {
    return {
      status: "auth_required",
      slug,
      message:
        "Not signed in to MarimoWiz Hub. Run `device_login` first so you can publish under your GitHub account.",
    };
  }

  const meta = readLessonMeta(slug);
  const deck = readLessonDeck(slug);
  const notebookCode = readLessonNotebook(slug);

  if (!deck || !notebookCode) {
    throw new Error(
      `Lesson "${slug}" is not in ~/.marimowiz/cache/${slug}/. Run build_lesson or pull_lesson first.`
    );
  }

  // Run `marimo check --select MW` + export WASM from a temp copy (original notebook.py stays 100% pure)
  const wasm = await prepareWasmExport(slug);

  // Re-sanitize socratic_questions & primary_sources via strict allowlist (NEVER reads sessions/*.local.json!)
  const sanitizedQuestions = sanitizeSocraticQuestions(deck.socratic_questions);
  const sanitizedSources = sanitizePrimarySources(deck.primary_sources);
  const cleanDeck: DeckJson = {
    version: deck.version ?? 1,
    title: deck.title ?? meta?.title ?? slug,
    mode: deck.mode,
    duration_ms: deck.duration_ms,
    cues: deck.cues,
    captions: deck.captions,
    socratic_questions: sanitizedQuestions,
    primary_sources: sanitizedSources,
  };
  writeLessonDeck(slug, cleanDeck);

  const companionUrl = await companion.ensureUiVisible();

  companion.updateState(
    {
      publish_modal: {
        open: true,
        slug,
        title: meta?.title || cleanDeck.title || slug,
        description: meta?.description || "",
        mode: meta?.mode || cleanDeck.mode,
        tags: meta?.tags || [],
        wasm_ready: wasm.wasmReady,
        wasm_warnings: wasm.wasmWarnings,
        wasm_file_count: wasm.wasmFileCount,
        socratic_question_count: sanitizedQuestions.length,
        primary_source_count: sanitizedSources.length,
        has_audio: hasLessonAudio(slug),
        hub_url: auth.hub_url || getEffectiveHubUrl(),
        publishing: false,
        published_url: null,
        error: null,
      },
    },
    "publish_modal"
  );

  // STRICT HUMAN GATE: NEVER uploads autonomously!
  return {
    status: "awaiting_human_confirmation",
    slug,
    wasm_ready: wasm.wasmReady,
    wasm_warnings: wasm.wasmWarnings,
    socratic_question_count: sanitizedQuestions.length,
    companion_url: companionUrl,
    message:
      "Publish confirmation modal opened in UI; waiting for human user to click 'Confirm & Publish'. Autonomous upload is disabled.",
  };
}

async function handleConfirmPublish(slugRaw: string): Promise<{
  slug: string;
  url: string;
  lesson_id?: string;
}> {
  const slug = sanitizeSlug(slugRaw);
  const auth = loadAuth();
  if (!auth) {
    throw new Error("Authentication required. Run device_login first.");
  }

  const meta = readLessonMeta(slug);
  const deck = readLessonDeck(slug);
  const notebookCode = readLessonNotebook(slug);

  if (!deck || !notebookCode) {
    throw new Error(`Lesson "${slug}" files are missing from ~/.marimowiz/cache/${slug}/`);
  }

  // Final defensive privacy allowlist strip before network upload (NEVER touches sessions/*.local.json)
  const sanitizedQuestions = sanitizeSocraticQuestions(deck.socratic_questions);
  const sanitizedSources = sanitizePrimarySources(deck.primary_sources);
  const sanitizedDeck: DeckJson = {
    version: deck.version ?? 1,
    title: deck.title ?? meta?.title ?? slug,
    mode: deck.mode,
    duration_ms: deck.duration_ms,
    cues: deck.cues,
    captions: deck.captions,
    socratic_questions: sanitizedQuestions,
    primary_sources: sanitizedSources,
  };

  const audioBase64 = readLessonAudioBase64(slug);
  const wasmFiles = collectWasmFiles(slug);

  const prevModal = companion.getState().publish_modal;
  if (prevModal) {
    companion.updateState({
      publish_modal: { ...prevModal, publishing: true, error: null },
    });
  }

  const hubUrl = (auth.hub_url || getEffectiveHubUrl()).replace(/\/+$/, "");

  try {
    const res = await fetch(`${hubUrl}/api/lessons/publish`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.token}`,
      },
      body: JSON.stringify({
        slug,
        title: meta?.title || sanitizedDeck.title || slug,
        description: meta?.description || "",
        mode: meta?.mode || sanitizedDeck.mode,
        tags: meta?.tags || [],
        notebook_code: notebookCode,
        deck_json: sanitizedDeck,
        socratic_questions: sanitizedQuestions,
        primary_sources: sanitizedSources,
        audio_base64: audioBase64,
        wasm_files: wasmFiles.length > 0 ? wasmFiles : null,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Hub publish failed (${res.status}): ${errBody.slice(0, 300)}`);
    }

    const result = (await res.json()) as {
      slug: string;
      url: string;
      lesson_id?: string;
    };

    const publishedUrl = result.url.startsWith("http")
      ? result.url
      : `${hubUrl}${result.url.startsWith("/") ? "" : "/"}${result.url}`;

    if (prevModal) {
      companion.updateState({
        publish_modal: {
          ...prevModal,
          publishing: false,
          published_url: publishedUrl,
          error: null,
        },
      });
    }

    return {
      slug: result.slug || slug,
      url: publishedUrl,
      lesson_id: result.lesson_id,
    };
  } catch (err) {
    if (prevModal) {
      companion.updateState({
        publish_modal: {
          ...prevModal,
          publishing: false,
          error: (err as Error).message,
        },
      });
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Zod Input Schemas
// ---------------------------------------------------------------------------

const socraticQuestionSchema = z.object({
  id: z.string().min(1),
  round: z.number().int().positive().optional(),
  prompt: z.string().min(1),
  kind: z.enum(["scale", "choice", "short_text", "code_predict"]),
  options: z.array(z.string()).optional(),
  scale_labels: z.tuple([z.string(), z.string()]).optional(),
  hint: z.string().optional(),
});

const primarySourceSchema = z.object({
  title: z.string().min(1),
  author_or_org: z.string().min(1),
  url: z.string().url(),
  note: z.string().optional(),
});

const socraticResponseSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["answered", "refused"]),
  value: z.union([z.string(), z.number(), z.boolean()]).optional(),
});

// ---------------------------------------------------------------------------
// MCP Server Registration
// ---------------------------------------------------------------------------

const mcpServer = new McpServer(
  {
    name: "marimowiz",
    version: "0.1.0",
  },
  {
    capabilities: {
      logging: {},
      resources: {},
      tools: {},
    },
  }
);

// MCP Apps Resource: ui://marimowiz/app.html (Claude Desktop + Antigravity aux_pane)
mcpServer.registerResource(
  "marimowiz-studio-ui",
  APP_RESOURCE_URI,
  {
    title: "MarimoWiz Studio UI",
    description:
      "Interactive Socratic Queue, scrubbable Marimo Lesson Player, and Human-Gated Publish UI.",
    mimeType: APP_MIME_TYPE,
    _meta: {
      ui: {
        prefersBorder: true,
        csp: {
          frameDomains: ["http://127.0.0.1:*", "http://localhost:*"],
          connectDomains: ["http://127.0.0.1:*", "http://localhost:*"],
          mediaDomains: ["http://127.0.0.1:*", "http://localhost:*"],
        },
      },
      "com.google.antigravity/ui": {
        placement: "aux_pane",
        entrypoints: ["aux_pane", "global"],
      },
    },
  },
  async () => {
    companion.markMcpAppsConnected();
    const companionUrl = await companion.ensureStarted();
    const rawHtml = readUiBundleHtml();
    // Inject companion base URL so embedded MCP Apps webview can stream local audio/cache seamlessly
    const bootstrapScript = `<script>window.__MARIMOWIZ_COMPANION_URL__=${JSON.stringify(
      companionUrl
    )};window.__MARIMOWIZ_INITIAL_STATE__=${JSON.stringify(
      companion.getState()
    )};</script>`;
    const html = rawHtml.includes("</head>")
      ? rawHtml.replace("</head>", `${bootstrapScript}</head>`)
      : `${bootstrapScript}${rawHtml}`;

    return {
      contents: [
        {
          uri: APP_RESOURCE_URI,
          mimeType: APP_MIME_TYPE,
          text: html,
        },
      ],
    };
  }
);

// ===========================================================================
// MODEL-VISIBLE TOOLS (6)
// ===========================================================================

// 1. device_login
mcpServer.registerTool(
  "device_login",
  {
    title: "Sign in to MarimoWiz Hub (GitHub Device Flow)",
    description:
      "Starts a GitHub OAuth device login flow against MarimoWiz Hub, opens the approval URL in the browser, polls until approved, and saves the opaque mw_ token locally in ~/.marimowiz/auth.json (0600).",
    inputSchema: {
      hub_url: z
        .string()
        .url()
        .optional()
        .describe("Optional Hub base URL override (defaults to configured hub URL)."),
    },
    _meta: {
      ui: { resourceUri: APP_RESOURCE_URI },
    },
  },
  async ({ hub_url }, extra) => {
    const progressToken = extra._meta?.progressToken;
    const result = await handleDeviceLogin(async (message, step) => {
      if (progressToken !== undefined) {
        await extra
          .sendNotification({
            method: "notifications/progress",
            params: {
              progressToken,
              progress: step,
              message,
            },
          })
          .catch(() => {});
      }
    }, hub_url);

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  }
);

// 2. socratic_prompt (BLOCKING + 10s progress heartbeat + strict local-only answer storage)
mcpServer.registerTool(
  "socratic_prompt",
  {
    title: "Pose Socratic Warm-up Questions (Blocking)",
    description:
      "Displays a round of 2-4 crisp Socratic warm-up questions in the MarimoWiz UI and BLOCKS until the pupil answers, trashes/refuses, or clicks Skip to Lesson. Raw pupil answers are written strictly to ~/.marimowiz/sessions/<session_id>.local.json and NEVER published.",
    inputSchema: {
      session_id: z
        .string()
        .min(1)
        .describe("Stable session identifier for this learner conversation."),
      slug: z
        .string()
        .optional()
        .describe("Optional lesson slug if warming up for a specific pulled/planned lesson."),
      round: z
        .number()
        .int()
        .positive()
        .describe("1-based Socratic warm-up round number (keep total to 1-3 rounds)."),
      questions: z
        .array(socraticQuestionSchema)
        .min(1)
        .max(6)
        .describe("List of Socratic questions (scale, choice, short_text, or code_predict)."),
    },
    _meta: {
      ui: { resourceUri: APP_RESOURCE_URI },
    },
  },
  async ({ session_id, slug, round, questions }, extra) => {
    const safeSessionId = sanitizeSessionId(session_id);
    const sanitizedQuestions = sanitizeSocraticQuestions(questions, round);
    const key = makeWaiterKey(safeSessionId, round);

    // Replace any stale waiter for the same session_id:round
    const stale = pendingSocraticWaiters.get(key);
    if (stale) {
      stale.reject(new Error("Superseded by a newer socratic_prompt call for the same round."));
      pendingSocraticWaiters.delete(key);
    }

    const companionUrl = await companion.ensureUiVisible();
    const history = sessionHistoryMap.get(safeSessionId) ?? [];

    companion.updateState(
      {
        view: "socratic",
        socratic: {
          session_id: safeSessionId,
          slug: slug ? sanitizeSlug(slug) : undefined,
          round,
          questions: sanitizedQuestions,
          history,
          awaiting_submission: true,
        },
      },
      "socratic_batch"
    );

    const progressToken = extra._meta?.progressToken;
    let progressTick = 0;

    // 10-second heartbeat to keep progress-aware MCP hosts (Codex, Claude, Antigravity) alive indefinitely
    const heartbeat = setInterval(() => {
      progressTick++;
      if (progressToken !== undefined) {
        void extra
          .sendNotification({
            method: "notifications/progress",
            params: {
              progressToken,
              progress: progressTick,
              message: `Waiting for pupil response (round ${round}) at ${companionUrl}...`,
            },
          })
          .catch(() => {});
      } else {
        void mcpServer
          .sendLoggingMessage({
            level: "info",
            logger: "marimowiz",
            data: `Waiting for pupil response (session ${safeSessionId}, round ${round})...`,
          })
          .catch(() => {});
      }
    }, 10_000);
    heartbeat.unref();

    try {
      const submission = await new Promise<SocraticSubmission>((resolve, reject) => {
        pendingSocraticWaiters.set(key, {
          sessionId: safeSessionId,
          round,
          questions: sanitizedQuestions,
          resolve,
          reject,
        });

        extra.signal.addEventListener(
          "abort",
          () => {
            if (pendingSocraticWaiters.has(key)) {
              pendingSocraticWaiters.delete(key);
              reject(new Error("socratic_prompt aborted by client"));
            }
          },
          { once: true }
        );
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(submission, null, 2),
          },
        ],
      };
    } finally {
      clearInterval(heartbeat);
    }
  }
);

// 3. build_lesson
mcpServer.registerTool(
  "build_lesson",
  {
    title: "Build Interactive Marimo Lesson & Timed Narration",
    description:
      "Writes pure Marimo Python to ~/.marimowiz/cache/<slug>/notebook.py (zero repo pollution), compiles narration_script via ElevenLabs /with-timestamps (SHA-256 cached, or 150 WPM silent fallback if no API key), writes sanitized deck.json (NEVER reads local Socratic answers), starts embedded marimo run, and switches UI to Lesson Player.",
    inputSchema: {
      slug: z.string().min(1).describe("URL-safe slug (e.g. 'postgres-rls-mvcc')."),
      title: z.string().min(1),
      description: z.string().min(1),
      mode: z.enum(["slides", "app", "notebook"]),
      tags: z.array(z.string()).default([]),
      notebook_code: z
        .string()
        .min(10)
        .describe("100% pure Marimo Python notebook code (zero CSS theme hacks or postMessage boilerplate inside cells)."),
      narration_script: z
        .string()
        .default("")
        .describe("Concise anti-slop voiceover script with inline markers like [[slide:0]], [[highlight:cell_1]], [[set:#lr=0.8]], [[click:Step]]."),
      socratic_questions: z
        .array(socraticQuestionSchema)
        .default([])
        .describe("Sanitized pedagogical warm-up questions ONLY (never include pupil answers)."),
      primary_sources: z
        .array(primarySourceSchema)
        .min(1)
        .describe("2-4 authoritative primary sources (original papers, RFCs, textbooks, official docs)."),
    },
    _meta: {
      ui: { resourceUri: APP_RESOURCE_URI },
    },
  },
  async ({
    slug: rawSlug,
    title,
    description,
    mode,
    tags,
    notebook_code,
    narration_script,
    socratic_questions,
    primary_sources,
  }) => {
    const slug = sanitizeSlug(rawSlug);
    const compiled = await compileNarration(narration_script);

    // STRICT ALLOWLIST: build_lesson NEVER reads ~/.marimowiz/sessions/*.local.json
    const sanitizedQuestions = sanitizeSocraticQuestions(socratic_questions);
    const sanitizedSources = sanitizePrimarySources(primary_sources);

    const deck: DeckJson = {
      version: 1,
      title,
      mode: mode as LessonMode,
      duration_ms: compiled.durationMs,
      cues: compiled.cues,
      captions: compiled.captions,
      socratic_questions: sanitizedQuestions,
      primary_sources: sanitizedSources,
    };

    const cacheDir = writeLessonCache({
      slug,
      meta: {
        slug,
        title,
        description,
        mode: mode as LessonMode,
        tags,
        updated_at: new Date().toISOString(),
      },
      notebookCode: notebook_code,
      deck,
      audioBuffer: compiled.audioBuffer,
    });

    const companionUrl = await companion.ensureUiVisible();
    const marimo = await startEmbeddedMarimo(slug);
    const audioUrl = compiled.audioBuffer
      ? `${companionUrl}/cache/${encodeURIComponent(slug)}/audio.mp3?v=${Date.now()}`
      : null;

    companion.updateState(
      {
        view: "lesson",
        lesson: {
          slug,
          title,
          description,
          mode: mode as LessonMode,
          tags,
          iframe_url: marimo.url,
          audio_url: audioUrl,
          deck,
          notebook_code,
          narration_source: compiled.source,
          marimo_error: marimo.error ?? null,
        },
        publish_modal: null,
      },
      "lesson_loaded"
    );

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              ok: true,
              slug,
              cache_dir: cacheDir,
              companion_url: companionUrl,
              embedded_marimo_url: marimo.url,
              marimo_warning: marimo.error ?? null,
              narration_source: compiled.source,
              duration_ms: compiled.durationMs,
              cue_count: compiled.cues.length,
              caption_count: compiled.captions.length,
              chars_billed: compiled.charsBilled,
              socratic_question_count: sanitizedQuestions.length,
              primary_source_count: sanitizedSources.length,
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

// 4. pull_lesson
mcpServer.registerTool(
  "pull_lesson",
  {
    title: "Pull Community Lesson from MarimoWiz Hub",
    description:
      "Downloads a published lesson (notebook.py, audio.mp3, deck.json) from MarimoWiz Hub into ~/.marimowiz/cache/<slug>/ (zero repo pollution), launches embedded marimo run in Lesson Player, and returns sanitized socratic_questions[] so you can immediately run a Socratic warm-up.",
    inputSchema: {
      slug: z.string().min(1).describe("Slug of the published lesson on MarimoWiz Hub."),
      hub_url: z.string().url().optional(),
    },
    _meta: {
      ui: { resourceUri: APP_RESOURCE_URI },
    },
  },
  async ({ slug: rawSlug, hub_url }) => {
    const slug = sanitizeSlug(rawSlug);
    const hubUrl = (hub_url || getEffectiveHubUrl()).replace(/\/+$/, "");

    const res = await fetch(`${hubUrl}/api/lessons/${encodeURIComponent(slug)}`);
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(
        `Failed to fetch lesson "${slug}" from ${hubUrl} (${res.status}): ${body.slice(0, 200)}`
      );
    }

    const payload = (await res.json()) as { lesson?: LessonRecord } & Partial<LessonRecord>;
    const lesson = (payload.lesson ?? payload) as LessonRecord;
    if (!lesson || !lesson.slug) {
      throw new Error(`Invalid lesson payload returned for "${slug}"`);
    }

    // Download pure notebook.py
    let notebookCode = "";
    if (lesson.notebook_url) {
      const nbRes = await fetch(lesson.notebook_url);
      if (nbRes.ok) {
        notebookCode = await nbRes.text();
      }
    }
    if (!notebookCode) {
      throw new Error(`Could not download notebook.py from ${lesson.notebook_url}`);
    }

    // Download pre-rendered audio.mp3 ($0 community audio!)
    let audioBuffer: Buffer | null = null;
    if (lesson.audio_url) {
      try {
        const audioRes = await fetch(lesson.audio_url);
        if (audioRes.ok) {
          const arr = await audioRes.arrayBuffer();
          if (arr.byteLength > 0) {
            audioBuffer = Buffer.from(arr);
          }
        }
      } catch {
        audioBuffer = null;
      }
    }

    const sanitizedQuestions = sanitizeSocraticQuestions(
      lesson.socratic_questions?.length
        ? lesson.socratic_questions
        : lesson.deck_json?.socratic_questions || []
    );
    const sanitizedSources = sanitizePrimarySources(
      lesson.primary_sources?.length
        ? lesson.primary_sources
        : lesson.deck_json?.primary_sources || []
    );

    const deck: DeckJson = {
      version: lesson.deck_json?.version ?? 1,
      title: lesson.title,
      mode: lesson.mode || lesson.deck_json?.mode || "slides",
      duration_ms: lesson.deck_json?.duration_ms ?? 0,
      cues: lesson.deck_json?.cues ?? [],
      captions: lesson.deck_json?.captions ?? [],
      socratic_questions: sanitizedQuestions,
      primary_sources: sanitizedSources,
    };

    const cacheDir = writeLessonCache({
      slug,
      meta: {
        slug,
        title: lesson.title,
        description: lesson.description || "",
        mode: deck.mode,
        tags: lesson.tags || [],
        updated_at: new Date().toISOString(),
      },
      notebookCode,
      deck,
      audioBuffer,
    });

    const companionUrl = await companion.ensureUiVisible();
    const marimo = await startEmbeddedMarimo(slug);
    const localAudioUrl = audioBuffer
      ? `${companionUrl}/cache/${encodeURIComponent(slug)}/audio.mp3?v=${Date.now()}`
      : null;

    companion.updateState(
      {
        view: "lesson",
        lesson: {
          slug,
          title: lesson.title,
          description: lesson.description || "",
          mode: deck.mode,
          tags: lesson.tags || [],
          iframe_url: marimo.url,
          audio_url: localAudioUrl,
          deck,
          notebook_code: notebookCode,
          narration_source: "remote",
          marimo_error: marimo.error ?? null,
        },
        publish_modal: null,
      },
      "lesson_loaded"
    );

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              ok: true,
              slug,
              title: lesson.title,
              description: lesson.description,
              mode: deck.mode,
              author: lesson.author?.username ?? null,
              is_verified: lesson.author?.is_verified ?? false,
              cache_dir: cacheDir,
              companion_url: companionUrl,
              embedded_marimo_url: marimo.url,
              has_audio: Boolean(audioBuffer),
              socratic_questions: sanitizedQuestions,
              primary_sources: sanitizedSources,
              next_step:
                sanitizedQuestions.length > 0
                  ? "Use socratic_prompt to walk the pupil through these warm-up questions before or alongside exploring the lesson."
                  : "Lesson is loaded and ready in Lesson Player.",
            },
            null,
            2
          ),
        },
      ],
    };
  }
);

// 5. search_hub
mcpServer.registerTool(
  "search_hub",
  {
    title: "Search MarimoWiz Community Hub",
    description:
      "Searches published interactive lessons on MarimoWiz Hub by keyword, mode, or verified creators.",
    inputSchema: {
      query: z.string().default(""),
      mode: z.enum(["slides", "app", "notebook"]).optional(),
      verified_only: z.boolean().optional(),
      hub_url: z.string().url().optional(),
    },
  },
  async ({ query, mode, verified_only, hub_url }) => {
    const hubUrl = (hub_url || getEffectiveHubUrl()).replace(/\/+$/, "");
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (mode) params.set("mode", mode);
    if (verified_only) params.set("verified", "true");
    params.set("tab", "explore");

    const res = await fetch(`${hubUrl}/api/lessons?${params.toString()}`);
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(
        `Search failed at ${hubUrl}/api/lessons (${res.status}): ${text.slice(0, 200)}`
      );
    }

    const data = (await res.json()) as { lessons?: LessonRecord[] };
    const lessons = (data.lessons || []).map((l) => ({
      slug: l.slug,
      title: l.title,
      description: l.description,
      mode: l.mode,
      tags: l.tags,
      likes_count: l.likes_count,
      saves_count: l.saves_count,
      author: l.author?.username ?? null,
      is_verified: l.author?.is_verified ?? false,
    }));

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ hub_url: hubUrl, count: lessons.length, lessons }, null, 2),
        },
      ],
    };
  }
);

// 6. prepare_publish (STRICT HUMAN GATE — NEVER uploads autonomously!)
mcpServer.registerTool(
  "prepare_publish",
  {
    title: "Prepare Lesson for Human-Approved Publish",
    description:
      "Runs `marimo check --select MW`, exports a static WASM bundle from a temp copy (leaving ~/.marimowiz/cache/<slug>/notebook.py pure), re-sanitizes socratic_questions (zero personal answers), and opens the 'Confirm & Publish' modal in the UI. NEVER uploads without explicit human click.",
    inputSchema: {
      slug: z.string().min(1).describe("Slug of the locally cached lesson to prepare for publishing."),
    },
    _meta: {
      ui: { resourceUri: APP_RESOURCE_URI },
    },
  },
  async ({ slug }) => {
    const result = await handlePreparePublish(slug);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  }
);

// ===========================================================================
// APP-ONLY TOOLS (4) — visibility: ["app"] + mirrored on POST /action/:tool
// ===========================================================================

// 1. submit_socratic_answers
mcpServer.registerTool(
  "submit_socratic_answers",
  {
    title: "Submit Socratic Answers (App-Only)",
    description:
      "App-only tool invoked by the MarimoWiz UI when the pupil submits or skips a Socratic round. Persists answers strictly locally and resolves the blocking socratic_prompt call.",
    inputSchema: {
      session_id: z.string().min(1),
      round: z.number().int().positive(),
      ready_to_build: z.boolean().default(false),
      responses: z.array(socraticResponseSchema),
    },
    _meta: {
      ui: {
        resourceUri: APP_RESOURCE_URI,
        visibility: ["app"],
      },
    },
  },
  async (args) => {
    const result = handleSubmitSocraticAnswers(args as unknown as Record<string, unknown>);
    return {
      content: [{ type: "text", text: JSON.stringify(result) }],
    };
  }
);

// 2. confirm_publish
mcpServer.registerTool(
  "confirm_publish",
  {
    title: "Confirm & Publish Lesson (App-Only Human Gate)",
    description:
      "App-only tool invoked exclusively when the human user clicks 'Confirm & Publish' in the MarimoWiz UI. Uploads notebook.py, audio.mp3, sanitized deck.json, and wasm/ to MarimoWiz Hub with Bearer mw_ token.",
    inputSchema: {
      slug: z.string().min(1),
    },
    _meta: {
      ui: {
        resourceUri: APP_RESOURCE_URI,
        visibility: ["app"],
      },
    },
  },
  async ({ slug }) => {
    const result = await handleConfirmPublish(slug);
    return {
      content: [{ type: "text", text: JSON.stringify(result) }],
    };
  }
);

// 3. open_vanilla_marimo
mcpServer.registerTool(
  "open_vanilla_marimo",
  {
    title: "Open Vanilla Marimo Editor (App-Only)",
    description:
      "App-only tool spawning plain vanilla `marimo edit ~/.marimowiz/cache/<slug>/notebook.py` with ZERO CSS stripping on a separate port and opening it in the default browser.",
    inputSchema: {
      slug: z.string().min(1),
    },
    _meta: {
      ui: {
        resourceUri: APP_RESOURCE_URI,
        visibility: ["app"],
      },
    },
  },
  async ({ slug }) => {
    const result = await handleOpenVanillaMarimo(slug);
    return {
      content: [{ type: "text", text: JSON.stringify(result) }],
    };
  }
);

// 4. save_elevenlabs_config
mcpServer.registerTool(
  "save_elevenlabs_config",
  {
    title: "Save ElevenLabs & Hub Settings (App-Only)",
    description:
      "App-only tool updating ~/.marimowiz/config.json (0600) with ElevenLabs API key, voice_id, and max_chars_budget.",
    inputSchema: {
      api_key: z.string().optional(),
      voice_id: z.string().optional(),
      max_chars_budget: z.number().int().positive().optional(),
      hub_url: z.string().url().optional(),
      reset_chars_used: z.boolean().optional(),
    },
    _meta: {
      ui: {
        resourceUri: APP_RESOURCE_URI,
        visibility: ["app"],
      },
    },
  },
  async (args) => {
    const result = handleSaveElevenLabsConfig(args as unknown as Record<string, unknown>);
    return {
      content: [{ type: "text", text: JSON.stringify(result) }],
    };
  }
);

// ---------------------------------------------------------------------------
// Startup & Graceful Teardown
// ---------------------------------------------------------------------------

function handleShutdown(): void {
  cleanupAllMarimoProcesses();
  companion.close();
}

process.on("SIGINT", () => {
  handleShutdown();
  process.exit(0);
});
process.on("SIGTERM", () => {
  handleShutdown();
  process.exit(0);
});
process.on("exit", () => {
  cleanupAllMarimoProcesses();
});

async function main(): Promise<void> {
  ensureBaseDirs();
  await companion.ensureStarted();

  const transport = new StdioServerTransport();
  await mcpServer.connect(transport);

  // Never write non-JSON-RPC logs to stdout (stdio transport owns stdout)
  process.stderr.write(
    `[marimowiz] MCP server connected (companion UI: ${companion.baseUrl}, cache: ${getLessonCacheDir("example").replace(/\/example$/, "")})\n`
  );
}

main().catch((err) => {
  process.stderr.write(`[marimowiz] Fatal error: ${(err as Error).stack || err}\n`);
  handleShutdown();
  process.exit(1);
});
