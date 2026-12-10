import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  getLessonNotebookPath,
  getLessonWasmDir,
  readLessonNotebook,
  sanitizeSlug,
} from "./storage.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface MarimoCmd {
  bin: string;
  prefixArgs: string[];
}

interface ManagedProcess {
  slug: string;
  port: number;
  url: string;
  kind: "embedded" | "vanilla";
  child: ChildProcess;
}

const activeEmbedded = new Map<string, ManagedProcess>();
const activeVanilla = new Map<string, ManagedProcess>();

export function openInBrowser(url: string): void {
  try {
    if (process.platform === "darwin") {
      const child = spawn("open", [url], { detached: true, stdio: "ignore" });
      child.unref();
    } else if (process.platform === "win32") {
      const child = spawn("cmd", ["/c", "start", "", url], {
        detached: true,
        stdio: "ignore",
      });
      child.unref();
    } else {
      const child = spawn("xdg-open", [url], {
        detached: true,
        stdio: "ignore",
      });
      child.unref();
    }
  } catch {
    // Non-fatal in headless environments
  }
}

export function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (addr && typeof addr === "object") {
        const port = addr.port;
        server.close(() => resolve(port));
      } else {
        server.close(() => reject(new Error("Could not allocate free port")));
      }
    });
  });
}

function commandExists(bin: string, testArgs: string[] = ["--version"]): boolean {
  try {
    const res = spawnSync(bin, testArgs, {
      stdio: "ignore",
      timeout: 5000,
    });
    return res.status === 0;
  } catch {
    return false;
  }
}

let cachedMarimoCmd: MarimoCmd | null | undefined = undefined;

export function resolveMarimoCommand(): MarimoCmd | null {
  if (cachedMarimoCmd !== undefined) return cachedMarimoCmd;

  const homeBin = path.join(os.homedir(), ".local", "bin");
  const candidates: MarimoCmd[] = [
    { bin: "marimo", prefixArgs: [] },
    { bin: path.join(homeBin, "marimo"), prefixArgs: [] },
    { bin: "/opt/homebrew/bin/marimo", prefixArgs: [] },
    { bin: "python3", prefixArgs: ["-m", "marimo"] },
    { bin: "/opt/homebrew/bin/python3", prefixArgs: ["-m", "marimo"] },
    { bin: "uvx", prefixArgs: ["marimo"] },
    { bin: path.join(homeBin, "uvx"), prefixArgs: ["marimo"] },
  ];

  for (const c of candidates) {
    if (commandExists(c.bin, [...c.prefixArgs, "--version"])) {
      cachedMarimoCmd = c;
      return c;
    }
  }

  cachedMarimoCmd = null;
  return null;
}

export function resolveMarimoAssetsDir(): string | null {
  const candidates = [
    process.env.MARIMOWIZ_ASSETS_DIR,
    path.resolve(__dirname, "..", "..", "marimo-assets"),
    path.resolve(__dirname, "..", "marimo-assets"),
    path.resolve(process.cwd(), "marimo-assets"),
  ].filter((p): p is string => Boolean(p));

  for (const dir of candidates) {
    if (
      fs.existsSync(path.join(dir, "host-theme.css")) &&
      fs.existsSync(path.join(dir, "director-bridge.html"))
    ) {
      return dir;
    }
  }
  return null;
}

/**
 * Injects external css_file + html_head_file into marimo.App(...) ONLY on a
 * temporary runner/export copy. Never modifies ~/.marimowiz/cache/<slug>/notebook.py.
 */
export function injectMarimoAppAssets(
  notebookCode: string,
  cssPath: string,
  htmlHeadPath: string
): string {
  const pyCss = JSON.stringify(cssPath);
  const pyHead = JSON.stringify(htmlHeadPath);

  // Match marimo.App(...) call (single or multi-line, non-nested parens)
  const appCallRegex = /marimo\.App\(([\s\S]*?)\)/;
  const match = appCallRegex.exec(notebookCode);
  if (!match) {
    return notebookCode;
  }

  const existingArgs = match[1].trim();
  let updatedArgs = existingArgs;

  const hasCss = /\bcss_file\s*=/.test(updatedArgs);
  const hasHead = /\bhtml_head_file\s*=/.test(updatedArgs);

  const additions: string[] = [];
  if (!hasCss) additions.push(`css_file=${pyCss}`);
  if (!hasHead) additions.push(`html_head_file=${pyHead}`);

  if (additions.length === 0) {
    return notebookCode;
  }

  let replacement: string;
  if (!updatedArgs) {
    replacement = `marimo.App(${additions.join(", ")})`;
  } else {
    const trimmedNoTrailingComma = updatedArgs.replace(/,\s*$/, "");
    replacement = `marimo.App(${trimmedNoTrailingComma}, ${additions.join(", ")})`;
  }

  return (
    notebookCode.slice(0, match.index) +
    replacement +
    notebookCode.slice(match.index + match[0].length)
  );
}

function getTempWorkDir(prefix: "run" | "export", slug: string): string {
  const safe = sanitizeSlug(slug);
  const baseTmp = fs.existsSync("/tmp") ? "/tmp" : os.tmpdir();
  return path.join(baseTmp, `marimowiz-${prefix}-${safe}`);
}

export function prepareDecoratedTempNotebook(
  slug: string,
  prefix: "run" | "export"
): { tempDir: string; tempNotebookPath: string; injectedAssets: boolean } {
  const notebookCode = readLessonNotebook(slug);
  if (notebookCode === null) {
    throw new Error(`Notebook not found in cache for slug "${slug}"`);
  }

  const tempDir = getTempWorkDir(prefix, slug);
  fs.mkdirSync(tempDir, { recursive: true });

  const assetsDir = resolveMarimoAssetsDir();
  let finalCode = notebookCode;
  let injectedAssets = false;

  if (assetsDir) {
    const dstCss = path.join(tempDir, "host-theme.css");
    const dstHead = path.join(tempDir, "director-bridge.html");
    fs.copyFileSync(path.join(assetsDir, "host-theme.css"), dstCss);
    fs.copyFileSync(path.join(assetsDir, "director-bridge.html"), dstHead);
    // Relative filenames work cleanly for both `marimo run` and `marimo export html-wasm`
    finalCode = injectMarimoAppAssets(
      notebookCode,
      "host-theme.css",
      "director-bridge.html"
    );
    injectedAssets = true;
  }

  const tempNotebookPath = path.join(tempDir, "notebook.py");
  fs.writeFileSync(tempNotebookPath, finalCode, "utf8");

  return { tempDir, tempNotebookPath, injectedAssets };
}

async function waitForHttpReady(
  url: string,
  child: ChildProcess,
  timeoutMs = 14_000
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      return false;
    }
    try {
      const res = await fetch(url, { method: "GET" });
      if (res.status < 500) {
        return true;
      }
    } catch {
      // keep polling
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function killManagedProcess(proc: ManagedProcess | undefined): void {
  if (!proc) return;
  try {
    if (proc.child.exitCode === null) {
      proc.child.kill("SIGTERM");
    }
  } catch {
    // ignore
  }
}

/**
 * Starts an embedded `marimo run` process on an ephemeral localhost port using
 * a temporary copy with external host-theme.css + director-bridge.html injected.
 * Original ~/.marimowiz/cache/<slug>/notebook.py remains 100% pure.
 */
export async function startEmbeddedMarimo(slug: string): Promise<{
  url: string | null;
  port: number | null;
  error?: string;
}> {
  const safe = sanitizeSlug(slug);

  // Tear down any previous embedded runner for this slug
  const prev = activeEmbedded.get(safe);
  if (prev) {
    killManagedProcess(prev);
    activeEmbedded.delete(safe);
  }

  const marimoCmd = resolveMarimoCommand();
  if (!marimoCmd) {
    return {
      url: null,
      port: null,
      error:
        "Marimo CLI not found in PATH (checked marimo, python3 -m marimo, uvx marimo). Running in fallback player view.",
    };
  }

  const { tempDir, tempNotebookPath } = prepareDecoratedTempNotebook(safe, "run");
  const port = await findFreePort();
  const url = `http://127.0.0.1:${port}`;

  const args = [
    ...marimoCmd.prefixArgs,
    "run",
    "--headless",
    "--no-token",
    "--host",
    "127.0.0.1",
    "--port",
    String(port),
    tempNotebookPath,
  ];

  const stderrChunks: string[] = [];
  const child = spawn(marimoCmd.bin, args, {
    cwd: tempDir,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env },
  });

  child.stderr?.on("data", (chunk: Buffer) => {
    if (stderrChunks.length < 20) stderrChunks.push(chunk.toString("utf8"));
  });

  const managed: ManagedProcess = {
    slug: safe,
    port,
    url,
    kind: "embedded",
    child,
  };
  activeEmbedded.set(safe, managed);

  child.on("exit", () => {
    if (activeEmbedded.get(safe)?.child === child) {
      activeEmbedded.delete(safe);
    }
  });

  const ready = await waitForHttpReady(url, child, 15_000);
  if (!ready) {
    killManagedProcess(managed);
    activeEmbedded.delete(safe);
    const detail = stderrChunks.join("").trim().slice(0, 300);
    return {
      url: null,
      port: null,
      error: `Embedded marimo run did not become ready on port ${port}${detail ? `: ${detail}` : ""}`,
    };
  }

  return { url, port };
}

/**
 * Spawns PLAIN VANILLA `marimo edit ~/.marimowiz/cache/<slug>/notebook.py`
 * with ZERO host-theme.css and ZERO chrome stripping, and opens it in default browser.
 */
export async function openVanillaMarimo(slug: string): Promise<{
  url: string;
  port: number;
  notebook_path: string;
}> {
  const safe = sanitizeSlug(slug);
  const notebookPath = getLessonNotebookPath(safe);
  if (!fs.existsSync(notebookPath)) {
    throw new Error(`No cached notebook.py found for slug "${safe}"`);
  }

  // Reuse if already running for this slug
  const existing = activeVanilla.get(safe);
  if (existing && existing.child.exitCode === null) {
    openInBrowser(existing.url);
    return {
      url: existing.url,
      port: existing.port,
      notebook_path: notebookPath,
    };
  }

  const marimoCmd = resolveMarimoCommand();
  if (!marimoCmd) {
    throw new Error(
      "Marimo CLI is not installed. Install with `pip install marimo` or `uv tool install marimo`."
    );
  }

  const port = await findFreePort();
  const url = `http://127.0.0.1:${port}`;
  const args = [
    ...marimoCmd.prefixArgs,
    "edit",
    "--headless",
    "--no-token",
    "--host",
    "127.0.0.1",
    "--port",
    String(port),
    notebookPath,
  ];

  const child = spawn(marimoCmd.bin, args, {
    cwd: path.dirname(notebookPath),
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env },
  });

  const managed: ManagedProcess = {
    slug: safe,
    port,
    url,
    kind: "vanilla",
    child,
  };
  activeVanilla.set(safe, managed);

  child.on("exit", () => {
    if (activeVanilla.get(safe)?.child === child) {
      activeVanilla.delete(safe);
    }
  });

  const ready = await waitForHttpReady(url, child, 15_000);
  if (!ready) {
    killManagedProcess(managed);
    activeVanilla.delete(safe);
    throw new Error(`Vanilla marimo edit failed to start on port ${port}`);
  }

  openInBrowser(url);
  return { url, port, notebook_path: notebookPath };
}

export interface WasmExportResult {
  wasmReady: boolean;
  wasmWarnings: string[];
  wasmDir: string;
  wasmFileCount: number;
}

function countFilesRecursive(dir: string): number {
  if (!fs.existsSync(dir)) return 0;
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) count += countFilesRecursive(full);
    else if (entry.isFile()) count++;
  }
  return count;
}

/**
 * Runs `marimo check notebook.py --select MW` + exports static WASM bundle from
 * a temporary copy with host-theme.css & director-bridge.html injected ONLY on the temp copy.
 * Original ~/.marimowiz/cache/<slug>/notebook.py stays 100% untouched.
 */
export async function prepareWasmExport(slug: string): Promise<WasmExportResult> {
  const safe = sanitizeSlug(slug);
  const pureNotebookPath = getLessonNotebookPath(safe);
  const wasmDir = getLessonWasmDir(safe);
  const warnings: string[] = [];

  if (!fs.existsSync(pureNotebookPath)) {
    throw new Error(`Cannot prepare publish: notebook.py missing for "${safe}"`);
  }

  const marimoCmd = resolveMarimoCommand();
  if (!marimoCmd) {
    warnings.push(
      "Marimo CLI not found locally; publishing pure notebook.py without static WASM bundle (web hub will render fallback view)."
    );
    return {
      wasmReady: false,
      wasmWarnings: warnings,
      wasmDir,
      wasmFileCount: 0,
    };
  }

  // 1. Run `marimo check notebook.py --select MW` on the pure notebook
  const checkRes = spawnSync(
    marimoCmd.bin,
    [...marimoCmd.prefixArgs, "check", pureNotebookPath, "--select", "MW"],
    { encoding: "utf8", timeout: 25_000 }
  );
  const checkOutput = [checkRes.stdout, checkRes.stderr]
    .filter(Boolean)
    .join("\n")
    .trim();
  if (checkRes.status !== 0 && checkOutput) {
    const lines = checkOutput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .slice(0, 8);
    warnings.push(...lines);
  }

  // 2. Copy to /tmp/marimowiz-export-<slug>/notebook.py & inject theme + director bridge ONLY on temp copy
  const { tempDir, tempNotebookPath } = prepareDecoratedTempNotebook(
    safe,
    "export"
  );

  // Clean previous wasm export dir
  if (fs.existsSync(wasmDir)) {
    fs.rmSync(wasmDir, { recursive: true, force: true });
  }
  fs.mkdirSync(wasmDir, { recursive: true });

  // 3. Export html-wasm --mode run
  const exportRes = spawnSync(
    marimoCmd.bin,
    [
      ...marimoCmd.prefixArgs,
      "export",
      "html-wasm",
      "--mode",
      "run",
      "--force",
      "-o",
      wasmDir,
      tempNotebookPath,
    ],
    { cwd: tempDir, encoding: "utf8", timeout: 60_000 }
  );

  const fileCount = countFilesRecursive(wasmDir);
  const hasIndexHtml = fs.existsSync(path.join(wasmDir, "index.html"));

  if (exportRes.status !== 0 || !hasIndexHtml) {
    const errOut = [exportRes.stderr, exportRes.stdout]
      .filter(Boolean)
      .join("\n")
      .trim()
      .slice(0, 300);
    warnings.push(
      `WASM export did not produce index.html${errOut ? `: ${errOut}` : ""}`
    );
    return {
      wasmReady: false,
      wasmWarnings: warnings,
      wasmDir,
      wasmFileCount: fileCount,
    };
  }

  return {
    wasmReady: true,
    wasmWarnings: warnings,
    wasmDir,
    wasmFileCount: fileCount,
  };
}

export function cleanupAllMarimoProcesses(): void {
  for (const proc of activeEmbedded.values()) {
    killManagedProcess(proc);
  }
  activeEmbedded.clear();
  for (const proc of activeVanilla.values()) {
    killManagedProcess(proc);
  }
  activeVanilla.clear();
}
