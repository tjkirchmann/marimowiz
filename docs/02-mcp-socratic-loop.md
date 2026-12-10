# Doc 2: MCP Server & Blocking Socratic Loop Spec

## 1. Desktop App Targets & Dual-Transport UI
We target **Desktop Apps ONLY** (no VS Code extension):
- **Codex Desktop App** (Primary Demo): Local MCP server + auto-opened localhost companion UI (`http://127.0.0.1:<port>`) styled to blend into Codex Desktop.
- **Claude Desktop App**: Native MCP Apps (`ui://socratic/app.html`) sidepanel.
- **Antigravity Desktop App**: Native MCP Apps (`ui://socratic/app.html`) with `com.google.antigravity/ui` `aux_pane` + `global` entrypoints.

### Single UI Bundle, Dual Delivery
Build `mcp-server/ui/` once with Vite + `vite-plugin-singlefile` into `ui/dist/index.html`:
1. **MCP Apps Resource**: `ui://socratic/app.html` (`mimeType: "text/html;profile=mcp-app"`). Inherits host `--color-*` and `--font-sans` via `applyHostStyleVariables` / `useHostStyles`.
2. **Localhost Companion Server**: Embedded Node HTTP server on an ephemeral port (`127.0.0.1:<port>`) serving the exact same `index.html`, plus:
   - `GET /events` — Server-Sent Events (SSE) pushing live Socratic batches, lesson loads, and publish modals.
   - `POST /action/:toolName` — Mirrors `app.callServerTool` for app-only actions (`submit_socratic_answers`, `confirm_publish`, `open_vanilla_marimo`, `save_elevenlabs_config`).
   - Auto-opens `http://127.0.0.1:<port>` in the default browser on the first UI tool call if no MCP Apps `ui/initialize` handshake occurred.

---

## 2. Codex Timeout Protection (CRITICAL)
Codex defaults MCP tool calls to **60 seconds**. Because `socratic_prompt` blocks while the pupil thinks:
1. Ship `.codex/config.toml.example` with **`tool_timeout_sec = 600`** (10 minutes):
   ```toml
   [mcp_servers.socratic-marimo]
   command = "node"
   args = ["/ABS/PATH/TO/mcp-server/dist/index.js"]
   startup_timeout_sec = 20
   tool_timeout_sec = 600
   ```
2. Inside `socratic_prompt`, emit MCP `notifications/progress` every **10 seconds** (`"Waiting for pupil response..."`) to keep progress-aware MCP hosts alive indefinitely.

---

## 3. Local Filesystem Layout (Zero Repo Pollution!)
**NEVER write lesson files or cache folders into the user's git workspace** unless explicitly asked. Everything lives cleanly under `~/.socratic-marimo/`:
```text
~/.socratic-marimo/
├── auth.json                       # 0600 — { hub_url, token, username, avatar_url, is_verified }
├── config.json                     # 0600 — { elevenlabs_api_key, voice_id, max_chars_budget, chars_used }
├── sessions/
│   └── <session_id>.local.json     # 0600 — Private pupil answers & notes (NEVER uploaded!)
└── cache/
    ├── _audio/<sha256>.json        # ElevenLabs audio + alignment cache ($0 re-runs)
    └── <slug>/
        ├── notebook.py             # 100% pure Marimo code
        ├── audio.mp3               # Pre-rendered voiceover
        ├── deck.json               # Compiled timeline + captions + sanitized socratic_questions + primary_sources
        └── wasm/                   # Exported static WASM bundle (for publish / offline preview)
```

---

## 4. Exact MCP Tool Contracts

### Model-Visible Tools (6)
1. **`device_login()`**
   - Calls `POST <HUB_URL>/api/auth/device/start` → receives `{ code, secret, verify_url }`.
   - Opens `verify_url` (`<HUB_URL>/device?code=MARA-7K2P`) in browser and returns progress notifications while polling `GET /api/auth/device/poll?code=...&secret=...` every 2s (up to 3 min).
   - Saves `{ hub_url, token, username, avatar_url, is_verified }` to `~/.socratic-marimo/auth.json` (`0600`).

2. **`socratic_prompt({ session_id, slug?, round, questions })`** — **BLOCKING**
   - `questions[]`:
     ```ts
     {
       id: string;
       prompt: string;
       kind: "scale" | "choice" | "short_text" | "code_predict";
       options?: string[];
       scale_labels?: [string, string];
       hint?: string;
     }
     ```
   - Immediately sends batch to UI (`ontoolinput` + SSE `socratic_batch`) and awaits an in-memory Promise keyed by `session_id + ":" + round`.
   - Emits `notifications/progress` every 10s.
   - When UI calls `submit_socratic_answers`, writes raw pupil responses ONLY to `~/.socratic-marimo/sessions/<session_id>.local.json` and resolves the tool call with:
     ```json
     {
       "session_id": "abc",
       "round": 1,
       "ready_to_build": false,
       "responses": [
         { "id": "q1", "status": "answered", "value": "Overshoots & oscillates" },
         { "id": "q2", "status": "refused" }
       ]
     }
     ```

3. **`build_lesson({ slug, title, description, mode, tags, notebook_code, narration_script, socratic_questions, primary_sources })`**
   - Writes pure Python to `~/.socratic-marimo/cache/<slug>/notebook.py`.
   - Compiles `narration_script` via ElevenLabs `/with-timestamps` (SHA-256 cached) → `audio.mp3` + cue timestamps + captions.
   - Strictly allowlists `socratic_questions` fields (`id`, `round`, `prompt`, `kind`, `options`, `scale_labels`, `hint`) — **never reads `sessions/*.local.json`**.
   - Writes `deck.json`.
   - Starts embedded `marimo run` (with external `host-theme.css` + `director-bridge.html`) on a managed localhost port and updates UI to Lesson Player mode.

4. **`pull_lesson({ slug })`**
   - Fetches `GET <HUB_URL>/api/lessons/<slug>`.
   - Downloads `notebook.py`, `audio.mp3`, `deck.json` (and `wasm/` if needed) into `~/.socratic-marimo/cache/<slug>/`.
   - Starts embedded `marimo run` immediately and loads Lesson Player (full scrubbable orchestration works out of the box for \$0).
   - Returns lesson summary + `socratic_questions[]` so the agent can immediately run the Socratic warm-up with the new pupil.

5. **`search_hub({ query, mode?, verified_only? })`**
   - Queries `GET <HUB_URL>/api/lessons?q=...` and returns compact matches (`slug`, `title`, `description`, `author`, `is_verified`, `mode`, `likes_count`, `tags`).

6. **`prepare_publish({ slug })`** — **STRICT HUMAN GATE**
   - Requires valid `~/.socratic-marimo/auth.json` (otherwise prompts `device_login`).
   - Runs `marimo check ~/.socratic-marimo/cache/<slug>/notebook.py --select MW` and collects any WASM compatibility warnings.
   - Copies `notebook.py` to `/tmp/socratic-export-<slug>/notebook.py`, injects `css_file` + `html_head_file` ONLY on the temp copy, and runs `marimo export html-wasm --mode run -o ~/.socratic-marimo/cache/<slug>/wasm`. (Original `notebook.py` stays 100% pure.)
   - Re-sanitizes `socratic_questions` via explicit allowlist (zero personal answers).
   - Opens the **`Confirm & Publish`** modal in the UI and returns `"Publish confirmation opened in UI; waiting for user approval."` **Never uploads autonomously.**

### App-Only Tools (`visibility: ["app"]` + Localhost `POST /action/...`)
1. **`submit_socratic_answers({ session_id, round, responses, ready_to_build })`** — resolves pending `socratic_prompt`.
2. **`confirm_publish({ slug })`** — triggered ONLY by human clicking **Confirm & Publish**; uploads `notebook.py`, `audio.mp3`, `deck.json`, and `wasm/` via `POST <HUB_URL>/api/lessons/publish` with Bearer token.
3. **`open_vanilla_marimo({ slug })`** — spawns **plain vanilla `marimo edit ~/.socratic-marimo/cache/<slug>/notebook.py`** (NO `host-theme.css`, NO stripping) on a separate port and opens it in a fresh browser tab.
4. **`save_elevenlabs_config({ api_key, voice_id?, max_chars_budget? })`** — updates `~/.socratic-marimo/config.json` (`0600`).

---

## Redirect Guardrails
If an agent tries any of the following, redirect it here:
- Creating lesson folders in the user's current project directory on `pull_lesson` / `build_lesson`
- Allowing the agent to upload directly without the human clicking `Confirm & Publish`
- Uploading `*.local.json` or raw pupil responses
- Forgetting `tool_timeout_sec = 600` or 10-second progress heartbeats
