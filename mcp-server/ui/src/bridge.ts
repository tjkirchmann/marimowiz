import type { CompanionState } from "./types";

declare global {
  interface Window {
    __MARIMOWIZ_COMPANION_URL__?: string;
    __MARIMOWIZ_INITIAL_STATE__?: CompanionState;
  }
}

export type TransportMode = "mcp-apps" | "sse-companion";

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id: number;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcMessage {
  jsonrpc?: "2.0";
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { code: number; message: string };
}

type StateListener = (state: CompanionState) => void;
type ThemeListener = (vars: Record<string, string>) => void;

const APP_ONLY_MCP_TOOLS = new Set([
  "submit_socratic_answers",
  "confirm_publish",
  "open_vanilla_marimo",
  "save_elevenlabs_config",
]);

function applyHostCssVariables(vars: Record<string, string>): Record<string, string> {
  const root = document.documentElement;
  const directorVars: Record<string, string> = {};

  for (const [key, val] of Object.entries(vars)) {
    if (typeof val !== "string" || !val.trim()) continue;
    root.style.setProperty(key, val);
  }

  // Map MCP Apps host CSS variables cleanly to MarimoWiz + Marimo director tokens
  const bg = vars["--color-background-primary"] || vars["--mw-bg"];
  const surface = vars["--color-background-secondary"] || vars["--mw-surface"];
  const text = vars["--color-text-primary"] || vars["--mw-text"];
  const muted = vars["--color-text-secondary"] || vars["--mw-muted"];
  const border = vars["--color-border-primary"] || vars["--mw-border"];
  const accent = vars["--color-accent"] || vars["--mw-accent"];
  const fontSans = vars["--font-sans"] || vars["--mw-font-sans"];
  const fontMono = vars["--font-mono"] || vars["--mw-font-mono"];

  if (bg) {
    root.style.setProperty("--mw-bg", bg);
    directorVars["--sm-bg"] = bg;
  }
  if (surface) {
    root.style.setProperty("--mw-surface", surface);
    directorVars["--sm-surface"] = surface;
  }
  if (text) {
    root.style.setProperty("--mw-text", text);
    directorVars["--sm-text"] = text;
  }
  if (muted) {
    root.style.setProperty("--mw-muted", muted);
    directorVars["--sm-muted"] = muted;
  }
  if (border) {
    root.style.setProperty("--mw-border", border);
    directorVars["--sm-border"] = border;
  }
  if (accent) {
    root.style.setProperty("--mw-accent", accent);
    directorVars["--sm-accent"] = accent;
  }
  if (fontSans) {
    root.style.setProperty("--mw-font-sans", fontSans);
    directorVars["--sm-font-sans"] = fontSans;
  }
  if (fontMono) {
    root.style.setProperty("--mw-font-mono", fontMono);
    directorVars["--sm-font-mono"] = fontMono;
  }

  return directorVars;
}

export class StudioBridge {
  private mode: TransportMode = "sse-companion";
  private companionBaseUrl: string;
  private sse: EventSource | null = null;
  private nextRpcId = 1;
  private pendingRpc = new Map<
    number,
    { resolve: (v: unknown) => void; reject: (e: Error) => void }
  >();
  private stateListeners = new Set<StateListener>();
  private themeListeners = new Set<ThemeListener>();
  private hostThemeVars: Record<string, string> = {};
  private mcpInitialized = false;

  constructor() {
    const injectedBase = window.__MARIMOWIZ_COMPANION_URL__;
    if (injectedBase && injectedBase.startsWith("http")) {
      this.companionBaseUrl = injectedBase.replace(/\/+$/, "");
    } else if (window.location.protocol.startsWith("http")) {
      this.companionBaseUrl = window.location.origin;
    } else {
      this.companionBaseUrl = "";
    }

    if (window.parent && window.parent !== window) {
      this.mode = "mcp-apps";
    }
  }

  getTransportMode(): TransportMode {
    return this.mode;
  }

  getHostThemeVars(): Record<string, string> {
    return this.hostThemeVars;
  }

  onState(cb: StateListener): () => void {
    this.stateListeners.add(cb);
    return () => this.stateListeners.delete(cb);
  }

  onTheme(cb: ThemeListener): () => void {
    this.themeListeners.add(cb);
    return () => this.themeListeners.delete(cb);
  }

  private emitState(state: CompanionState): void {
    for (const cb of this.stateListeners) {
      cb(state);
    }
  }

  private emitTheme(vars: Record<string, string>): void {
    this.hostThemeVars = { ...this.hostThemeVars, ...vars };
    for (const cb of this.themeListeners) {
      cb(this.hostThemeVars);
    }
  }

  start(): () => void {
    const onMessage = (event: MessageEvent) => {
      const msg = event.data as JsonRpcMessage | null;
      if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") return;

      // JSON-RPC response
      if (typeof msg.id === "number" && this.pendingRpc.has(msg.id)) {
        const entry = this.pendingRpc.get(msg.id)!;
        this.pendingRpc.delete(msg.id);
        if (msg.error) {
          entry.reject(new Error(msg.error.message || "MCP Apps RPC error"));
        } else {
          entry.resolve(msg.result);
        }
        return;
      }

      // Host context / style variables updates
      if (msg.method === "ui/notifications/host-context-changed" && msg.params) {
        const styles = (
          msg.params.styles as { variables?: Record<string, string> } | undefined
        )?.variables;
        if (styles) {
          const directorVars = applyHostCssVariables(styles);
          this.emitTheme(directorVars);
        }
      }

      // Direct tool input notification from MCP Apps host
      if (msg.method === "ui/notifications/tool-input" && msg.params) {
        void this.fetchSnapshot();
      }
    };

    window.addEventListener("message", onMessage);

    if (this.mode === "mcp-apps") {
      void this.initMcpAppsHandshake();
    }

    if (this.companionBaseUrl) {
      this.connectSse();
      void this.fetchSnapshot();
    } else if (window.__MARIMOWIZ_INITIAL_STATE__) {
      this.emitState(window.__MARIMOWIZ_INITIAL_STATE__);
    }

    return () => {
      window.removeEventListener("message", onMessage);
      if (this.sse) {
        this.sse.close();
        this.sse = null;
      }
    };
  }

  private sendHostRpc(
    method: string,
    params?: Record<string, unknown>,
    timeoutMs = 15_000
  ): Promise<unknown> {
    const id = this.nextRpcId++;
    const req: JsonRpcRequest = {
      jsonrpc: "2.0",
      id,
      method,
      params,
    };

    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        if (this.pendingRpc.has(id)) {
          this.pendingRpc.delete(id);
          reject(new Error(`MCP Apps RPC timed out (${method})`));
        }
      }, timeoutMs);

      this.pendingRpc.set(id, {
        resolve: (val) => {
          window.clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          window.clearTimeout(timer);
          reject(err);
        },
      });

      window.parent.postMessage(req, "*");
    });
  }

  private async initMcpAppsHandshake(): Promise<void> {
    try {
      const result = (await this.sendHostRpc(
        "ui/initialize",
        {
          protocolVersion: "2026-01-26",
          appInfo: { name: "marimowiz", version: "0.1.0" },
          appCapabilities: {},
        },
        2500
      )) as {
        hostContext?: { styles?: { variables?: Record<string, string> } };
      } | null;

      this.mcpInitialized = true;

      window.parent.postMessage(
        {
          jsonrpc: "2.0",
          method: "ui/notifications/initialized",
          params: {},
        },
        "*"
      );

      const vars = result?.hostContext?.styles?.variables;
      if (vars) {
        const directorVars = applyHostCssVariables(vars);
        this.emitTheme(directorVars);
      }
    } catch {
      // Host did not respond to ui/initialize; fall back gracefully to SSE companion
      this.mode = "sse-companion";
      this.mcpInitialized = false;
    }
  }

  private connectSse(): void {
    if (!this.companionBaseUrl) return;
    if (this.sse) {
      this.sse.close();
    }
    const es = new EventSource(`${this.companionBaseUrl}/events`);
    const handleEvent = (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as CompanionState;
        this.emitState(parsed);
      } catch {
        // ignore malformed frame
      }
    };
    es.addEventListener("state", handleEvent);
    es.addEventListener("socratic_batch", handleEvent);
    es.addEventListener("lesson_loaded", handleEvent);
    es.addEventListener("publish_modal", handleEvent);
    this.sse = es;
  }

  private async fetchSnapshot(): Promise<void> {
    if (!this.companionBaseUrl) return;
    try {
      const res = await fetch(`${this.companionBaseUrl}/api/state`);
      if (res.ok) {
        const state = (await res.json()) as CompanionState;
        this.emitState(state);
      }
    } catch {
      // ignore
    }
  }

  async callTool<T = unknown>(
    toolName: string,
    args: Record<string, unknown> = {}
  ): Promise<T> {
    // When running inside a native MCP Apps host (Claude Desktop / Antigravity), route app-only MCP tools over JSON-RPC tools/call
    if (this.mcpInitialized && APP_ONLY_MCP_TOOLS.has(toolName)) {
      try {
        const res = (await this.sendHostRpc("tools/call", {
          name: toolName,
          arguments: args,
        })) as {
          content?: Array<{ type: string; text?: string }>;
          isError?: boolean;
        };
        const text = res?.content?.[0]?.text;
        if (res?.isError) {
          throw new Error(text || `${toolName} failed`);
        }
        if (text) {
          try {
            return JSON.parse(text) as T;
          } catch {
            return text as unknown as T;
          }
        }
        return res as unknown as T;
      } catch (err) {
        // Fallback to localhost companion endpoint if available
        if (!this.companionBaseUrl) throw err;
      }
    }

    if (!this.companionBaseUrl) {
      throw new Error("Companion server URL unavailable");
    }

    const res = await fetch(
      `${this.companionBaseUrl}/action/${encodeURIComponent(toolName)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(args),
      }
    );

    const payload = (await res.json()) as {
      ok?: boolean;
      result?: T;
      error?: string;
    };
    if (!res.ok || payload.ok === false) {
      throw new Error(payload.error || `Action ${toolName} failed (${res.status})`);
    }
    return payload.result as T;
  }
}
