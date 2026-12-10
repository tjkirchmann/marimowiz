# Codex Kickoff Prompt (Copy & Paste at T-0)

Paste everything inside the block below directly into **Codex Desktop** once you open this repository.

---

```markdown
You are building **Socratic Marimo Studio** for a 90-minute Codex + Supabase hackathon.
Read ALL specifications in `docs/` before writing code—every constraint is deliberate and prevents known failure modes:
- `docs/01-supabase-auth-rls.md`
- `docs/02-mcp-socratic-loop.md`
- `docs/03-marimo-director-bridge.md`
- `docs/04-elevenlabs-narration.md`
- `docs/05-player-and-web-ui.md`
- `docs/BATTLE_PLAN.md`

## Product Vision
A minimal, low-cost, local-first learning platform for desktop coding agents (**Codex Desktop App**, **Claude Desktop App**, **Antigravity Desktop App**):
1. Before building a lesson, the agent runs an adaptive **Socratic diagnostic loop** via a **blocking MCP tool** (`socratic_prompt`) connected to a lightweight sidepanel/companion UI with a **left-side surfable question queue** where the pupil can answer OR trash/refuse individual questions.
2. The agent builds a **Marimo** lesson (`slides`, `app`, or `notebook`) whose `.py` code blocks are **100% pure lesson code** (zero theme/player framework clutter), designed for **half-screen desktop viewports (`480–760px`)**, rich in **interactive graphs, reactive widgets, 3D isometric visuals**, and optional `mo.iframe` web embeds.
3. The lesson is paired with a **concise, anti-slop ElevenLabs voiceover** (`/with-timestamps`) that drives a **scrubbable timeline** with **closed captions**, **timed slide turns**, **code block highlights**, and **timed Marimo widget clicks/value changes**.
4. A **Supabase + Next.js (Vercel)** community hub serves the **recorded interactive presentations** (WASM + pre-rendered `.mp3` + full scrubbable orchestration so community viewing costs $0), with **GitHub OAuth**, **`gh auth login`-style device login**, **strict human-only publish permission**, **privacy-stripped Socratic question sharing**, **Search**, **Likes/Saves**, **For You Page (FYP)**, **Admin Verified Badges (RLS-locked)**, **Share to X**, **mobile-first design**, and a **1-click `Copy Agent Prompt`** button so pulling a lesson locally is completely plug-and-play (cached in `~/.socratic-marimo/cache/<slug>/`, NEVER creating clutter in the user's repo).

## Hard Non-Negotiables (DO NOT VIOLATE)
- **Targets**: Codex Desktop App (primary demo), Claude Desktop App, Antigravity Desktop App. Do NOT build a VS Code extension.
- **Auth**: **GitHub OAuth ONLY** via Supabase. Do NOT use Email Magic Links (Supabase built-in SMTP hard-caps at 2 emails/hr and breaks demos).
- **Codex Timeout**: Include `.codex/config.toml.example` with `tool_timeout_sec = 600` (Codex defaults to 60s, which kills the blocking Socratic tool). Also emit MCP `notifications/progress` every 10s while blocked.
- **Vanilla Marimo vs. Stripped Embedded Marimo**:
  - Inside our embedded player (companion UI & web hub): strip Marimo's noisy chrome via external `host-theme.css` (`custom_css`).
  - Clicking top-left **`Open Marimo`**: launches **plain vanilla `marimo edit notebook.py`** in a separate browser tab with ZERO CSS stripping.
- **Zero Framework Code Inside Marimo Cells**: Never inject CSS, player scripts, or theme helpers into `@app.cell` blocks. Theme and orchestration live externally in `marimo-assets/host-theme.css` and `marimo-assets/director-bridge.html`.
- **Zero Repo Pollution on Pull**: `pull_lesson` and `build_lesson` store everything under `~/.socratic-marimo/cache/<slug>/`—never create folders in the user's current working directory unless explicitly asked.
- **Hard Privacy Split on Socratic Data**: Pupil answers live ONLY in `~/.socratic-marimo/sessions/<session_id>.local.json` and are NEVER uploaded. Published lessons include ONLY sanitized `socratic_questions[]` (`id`, `round`, `prompt`, `kind`, `options`, `scale_labels`, `hint`).
- **Strict Human-Gated Upload**: The agent CANNOT publish directly. `prepare_publish` only prepares the bundle and opens a `Confirm & Publish` modal; only a human click triggers `confirm_publish` / the upload endpoint.
- **Identical Bundled Orchestration**: The exact same `packages/player` `LessonPlayer` + `director-bridge.html` powers BOTH the Web Hub (`/lesson/[slug]`) AND local downloaded/built lessons.
- **Anti-Slop Narration + Primary Sources**: Scripts must be concise, concrete, 60–150s, zero grandstanding/hype/throat-clearing, and ALWAYS end with a **Primary Sources** closing slide + `primary_sources[]`.

## Monorepo Layout
```text
supabase-event/
├── docs/                          # Already present — source of truth specs
├── supabase/
│   └── schema.sql                 # Single runnable SQL migration (tables, triggers, RLS, RPCs, storage)
├── packages/
│   └── player/                    # Shared React LessonPlayer + scrubbable timeline + CC + director postMessage controller
├── marimo-assets/
│   ├── host-theme.css             # Chrome-stripping + host-variable theme for embedded Marimo ONLY
│   └── director-bridge.html       # ~60-line postMessage receiver for slide/highlight/click/set_value
├── web/                           # Next.js App Router + Tailwind + @supabase/ssr (Vercel deploy, mobile-first)
├── mcp-server/                    # Node/TS MCP server + Vite single-file UI (ui:// + localhost:PORT SSE)
├── skills/
│   └── socratic-marimo/SKILL.md   # Agent pedagogy, Marimo visual/3D isometric, anti-slop voiceover & primary sources rules
└── .codex/
    └── config.toml.example        # Ready-to-use Codex MCP config with tool_timeout_sec = 600
```

## Build Order (Optimize for Live Vercel Deploy by Minute 15)
1. Write `supabase/schema.sql` first so I can paste it into Supabase SQL Editor immediately.
2. Scaffold `packages/player/` + `marimo-assets/` (`host-theme.css`, `director-bridge.html`).
3. Build `web/` (GitHub OAuth, `/`, `/lesson/[slug]`, `/device`, `/admin`, API routes) — verify `npm run build` passes cleanly so we can run `npx vercel --prod` immediately.
4. Build `mcp-server/` + bundled `ui/` (all 6 model tools + 4 app-only tools, blocking Socratic queue, ElevenLabs `/with-timestamps` + SHA-256 cache, Marimo launcher, human-gated publish).
5. Write `skills/socratic-marimo/SKILL.md` and `.codex/config.toml.example`.

Start Step 1 & Step 2 right now. Keep code minimal, strongly typed, and dependency-light.
```
