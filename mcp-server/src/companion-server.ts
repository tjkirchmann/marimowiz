import fs from "node:fs";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openInBrowser } from "./marimo.js";
import {
  getLessonCacheDir,
  getPublicAuthState,
  getPublicConfigSummary,
  sanitizeSlug,
} from "./storage.js";
import type { CompanionState } from "./types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type CompanionActionHandler = (
  toolName: string,
  args: Record<string, unknown>
) => Promise<unknown>;

function resolveUiHtmlPath(): string {
  const candidates = [
    path.resolve(__dirname, "..", "ui", "dist", "index.html"),
    path.resolve(__dirname, "..", "..", "mcp-server", "ui", "dist", "index.html"),
    path.resolve(process.cwd(), "ui", "dist", "index.html"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

export function readUiBundleHtml(): string {
  const htmlPath = resolveUiHtmlPath();
  if (fs.existsSync(htmlPath)) {
    return fs.readFileSync(htmlPath, "utf8");
  }
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>MarimoWiz Studio</title></head>
<body style="background:#050a0f;color:#edf4f7;font-family:system-ui,sans-serif;padding:24px;">
  <h2 style="color:#34d399;margin:0 0 8px;">MarimoWiz Companion UI not built yet</h2>
  <p style="color:#869eb0;margin:0;">Run <code>npm --prefix mcp-server/ui run build</code> to generate <code>ui/dist/index.html</code>.</p>
</body>
</html>`;
}

function mimeTypeForPath(filePath: string): string {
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
    case ".mp3":
      return "audio/mpeg";
    case ".wav":
      return "audio/wav";
    case ".wasm":
      return "application/wasm";
    case ".svg":
      return "image/svg+xml";
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".py":
      return "text/plain; charset=utf-8";
    default:
      return "application/octet-stream";
  }
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > 5 * 1024 * 1024) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        resolve(
          parsed && typeof parsed === "object"
            ? (parsed as Record<string, unknown>)
            : {}
        );
      } catch (err) {
        reject(new Error(`Invalid JSON body: ${(err as Error).message}`));
      }
    });
    req.on("error", reject);
  });
}

export class CompanionServer {
  private server: http.Server | null = null;
  private port = 0;
  private sseClients = new Set<ServerResponse>();
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private actionHandler: CompanionActionHandler;
  private state: CompanionState;
  private mcpAppsHandshakeSeen = false;
  private browserAutoOpened = false;

  constructor(actionHandler: CompanionActionHandler) {
    this.actionHandler = actionHandler;
    this.state = {
      view: "idle",
      auth: getPublicAuthState(),
      config: getPublicConfigSummary(),
      socratic: null,
      lesson: null,
      publish_modal: null,
      device_login_pending: null,
    };
  }

  get baseUrl(): string {
    return this.port > 0 ? `http://127.0.0.1:${this.port}` : "";
  }

  getState(): CompanionState {
    return this.state;
  }

  markMcpAppsConnected(): void {
    this.mcpAppsHandshakeSeen = true;
  }

  hasMcpAppsConnection(): boolean {
    return this.mcpAppsHandshakeSeen;
  }

  updateState(patch: Partial<CompanionState>, eventName = "state"): void {
    this.state = {
      ...this.state,
      ...patch,
      auth: patch.auth ?? getPublicAuthState(),
      config: patch.config ?? getPublicConfigSummary(),
    };
    this.broadcast(eventName, this.state);
  }

  refreshMetaState(): void {
    this.state = {
      ...this.state,
      auth: getPublicAuthState(),
      config: getPublicConfigSummary(),
    };
    this.broadcast("state", this.state);
  }

  broadcast(eventName: string, payload: unknown): void {
    if (this.sseClients.size === 0) return;
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of Array.from(this.sseClients)) {
      try {
        res.write(frame);
      } catch {
        this.sseClients.delete(res);
      }
    }
  }

  async ensureStarted(): Promise<string> {
    if (this.server && this.port > 0) return this.baseUrl;

    this.server = http.createServer((req, res) => {
      void this.handleRequest(req, res);
    });

    await new Promise<void>((resolve, reject) => {
      this.server!.once("error", reject);
      this.server!.listen(0, "127.0.0.1", () => {
        const addr = this.server!.address();
        if (addr && typeof addr === "object") {
          this.port = addr.port;
        }
        resolve();
      });
    });

    this.heartbeatTimer = setInterval(() => {
      for (const res of Array.from(this.sseClients)) {
        try {
          res.write(": ping\n\n");
        } catch {
          this.sseClients.delete(res);
        }
      }
    }, 15_000);
    this.heartbeatTimer.unref();

    return this.baseUrl;
  }

  /**
   * Auto-opens the localhost companion UI in the default browser on the first UI tool call
   * if no MCP Apps ui/initialize handshake has occurred.
   */
  async ensureUiVisible(): Promise<string> {
    const url = await this.ensureStarted();
    if (
      !this.mcpAppsHandshakeSeen &&
      !this.browserAutoOpened &&
      process.env.MARIMOWIZ_NO_OPEN !== "1"
    ) {
      this.browserAutoOpened = true;
      openInBrowser(url);
    }
    return url;
  }

  close(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const res of Array.from(this.sseClients)) {
      try {
        res.end();
      } catch {
        // ignore
      }
    }
    this.sseClients.clear();
    if (this.server) {
      try {
        this.server.close();
      } catch {
        // ignore
      }
      this.server = null;
    }
  }

  private sendJson(res: ServerResponse, status: number, body: unknown): void {
    const payload = JSON.stringify(body);
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end(payload);
  }

  private async handleRequest(
    req: IncomingMessage,
    res: ServerResponse
  ): Promise<void> {
    const method = (req.method || "GET").toUpperCase();
    const parsedUrl = new URL(req.url || "/", `http://127.0.0.1:${this.port || 80}`);
    const pathname = parsedUrl.pathname;

    if (method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }

    // 1. Companion Single-File UI
    if (method === "GET" && (pathname === "/" || pathname === "/index.html")) {
      const html = readUiBundleHtml();
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(html);
      return;
    }

    // 2. Live SSE Stream
    if (method === "GET" && pathname === "/events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "Access-Control-Allow-Origin": "*",
      });
      res.write(`event: state\ndata: ${JSON.stringify(this.state)}\n\n`);
      this.sseClients.add(res);
      req.on("close", () => {
        this.sseClients.delete(res);
      });
      return;
    }

    // 3. Initial State Snapshot
    if (method === "GET" && pathname === "/api/state") {
      this.sendJson(res, 200, this.state);
      return;
    }

    // 4. App-Only Actions (POST /action/:toolName)
    if (method === "POST" && pathname.startsWith("/action/")) {
      const toolName = decodeURIComponent(pathname.slice("/action/".length));
      try {
        const body = await readJsonBody(req);
        const result = await this.actionHandler(toolName, body);
        this.sendJson(res, 200, { ok: true, result });
      } catch (err) {
        this.sendJson(res, 400, {
          ok: false,
          error: (err as Error).message || "Action failed",
        });
      }
      return;
    }

    // 5. Local Lesson Cache Static Server (/cache/<slug>/*) with HTTP Range support for audio.mp3
    if (method === "GET" && pathname.startsWith("/cache/")) {
      const rest = pathname.slice("/cache/".length);
      const slashIdx = rest.indexOf("/");
      if (slashIdx <= 0) {
        this.sendJson(res, 404, { error: "Not found" });
        return;
      }
      let slug: string;
      try {
        slug = sanitizeSlug(decodeURIComponent(rest.slice(0, slashIdx)));
      } catch {
        this.sendJson(res, 400, { error: "Invalid slug" });
        return;
      }

      const relPath = decodeURIComponent(rest.slice(slashIdx + 1));
      const baseDir = path.resolve(getLessonCacheDir(slug));
      const targetPath = path.resolve(baseDir, relPath);

      // Prevent path traversal outside ~/.marimowiz/cache/<slug>
      if (
        !targetPath.startsWith(baseDir + path.sep) ||
        !fs.existsSync(targetPath) ||
        !fs.statSync(targetPath).isFile()
      ) {
        this.sendJson(res, 404, { error: "File not found" });
        return;
      }

      const stat = fs.statSync(targetPath);
      const mime = mimeTypeForPath(targetPath);
      const rangeHeader = req.headers.range;

      if (rangeHeader) {
        const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
        if (match) {
          const start = match[1] ? parseInt(match[1], 10) : 0;
          const end = match[2]
            ? Math.min(parseInt(match[2], 10), stat.size - 1)
            : stat.size - 1;

          if (start <= end && start < stat.size) {
            res.writeHead(206, {
              "Content-Type": mime,
              "Content-Range": `bytes ${start}-${end}/${stat.size}`,
              "Accept-Ranges": "bytes",
              "Content-Length": end - start + 1,
              "Cache-Control": "no-cache",
              "Access-Control-Allow-Origin": "*",
            });
            fs.createReadStream(targetPath, { start, end }).pipe(res);
            return;
          }
        }
      }

      res.writeHead(200, {
        "Content-Type": mime,
        "Content-Length": stat.size,
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-cache",
        "Access-Control-Allow-Origin": "*",
      });
      fs.createReadStream(targetPath).pipe(res);
      return;
    }

    this.sendJson(res, 404, { error: "Not found" });
  }
}
