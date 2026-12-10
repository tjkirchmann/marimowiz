# MarimoWiz — Shared Cross-Agent Contracts (v1)

All 4 implementation agents MUST conform to these exact interfaces so branches merge cleanly with zero integration mismatches.

## 1. Brand & Local Paths
- **Product Name:** `MarimoWiz`
- **MCP Server Name:** `marimowiz`
- **Local Directory (Zero Repo Pollution):** `~/.marimowiz/`
  - `~/.marimowiz/auth.json` (`0600`)
  - `~/.marimowiz/config.json` (`0600`)
  - `~/.marimowiz/sessions/<session_id>.local.json` (`0600`, NEVER uploaded)
  - `~/.marimowiz/cache/_audio/<sha256>.json`
  - `~/.marimowiz/cache/<slug>/{notebook.py, audio.mp3, deck.json, wasm/}`
- **CLI Token Prefix:** `mw_` (SHA-256 hex stored in `public.cli_tokens.token_hash`)
- **Node Runtime on This Machine:** ALWAYS prefix commands with `export PATH="/Users/ty/.nvm/versions/node/v22.16.0/bin:$PATH"` (do NOT use `/opt/homebrew/bin/node`, which has a broken `llhttp` dylib).

## 2. Branch & Directory Ownership (Zero Overlap!)
- `feat/supabase-backend`: owns `supabase/**` (`schema.sql`, `functions/embed-lesson/**`, `functions/learn-search/**`, `seed/**`)
- `feat/player-marimo`: owns `packages/player/**` and `marimo-assets/**`
- `feat/web-hub`: owns `web/**` (imports `LessonPlayer` from `../packages/player` or `@marimowiz/player` via TS path alias)
- `feat/mcp-studio`: owns `mcp-server/**`, `skills/marimowiz/SKILL.md`, `.codex/config.toml.example`, `install.sh`

## 3. Shared Data Contracts (`DeckJson` & `LessonRecord`)
```ts
export type LessonMode = "slides" | "app" | "notebook";

export interface SocraticQuestion {
  id: string;
  round?: number;
  prompt: string;
  kind: "scale" | "choice" | "short_text" | "code_predict";
  options?: string[];
  scale_labels?: [string, string];
  hint?: string;
}

export interface CueEvent {
  at_ms: number;
  type: "slide" | "highlight" | "click" | "set_value";
  target: string;
  value?: string | number | boolean;
}

export interface CaptionChunk {
  start_ms: number;
  end_ms: number;
  text: string;
}

export interface PrimarySource {
  title: string;
  author_or_org: string;
  url: string;
  note?: string;
}

export interface DeckJson {
  version?: number;
  title?: string;
  mode: LessonMode;
  duration_ms: number;
  cues: CueEvent[];
  captions: CaptionChunk[];
  socratic_questions: SocraticQuestion[];
  primary_sources: PrimarySource[];
}

export interface ProfileSummary {
  id: string;
  username: string;
  avatar_url: string | null;
  is_verified: boolean;
  is_admin?: boolean;
}

export interface LessonRecord {
  id: string;
  author_id: string;
  slug: string;
  title: string;
  description: string;
  mode: LessonMode;
  tags: string[];
  notebook_url: string;
  wasm_url: string | null;
  audio_url: string | null;
  deck_json: DeckJson;
  socratic_questions: SocraticQuestion[];
  primary_sources: PrimarySource[];
  likes_count: number;
  saves_count: number;
  created_at: string;
  author?: ProfileSummary;
  similarity?: number;
}
```

## 4. `LessonPlayer` Props (`packages/player/src/index.ts`)
```ts
export interface LessonPlayerProps {
  iframeSrc?: string | null;
  wasmBaseUrl?: string | null; // Optional: when loading HTML from Supabase Storage, fetches index.html + injects <base href> into srcdoc!
  fallbackNotebookCode?: string | null; // Clean fallback view if WASM is absent
  audioUrl?: string | null;
  deck: DeckJson;
  hostThemeVars?: Record<string, string>;
  topBarLeft?: React.ReactNode;
  topBarRight?: React.ReactNode;
  onRequestPublish?: () => void;
  className?: string;
}
```
Exports from `packages/player/src/index.ts`:
- `LessonPlayer`
- `resolveStateAt`
- Types: `DeckJson`, `CueEvent`, `CaptionChunk`, `SocraticQuestion`, `PrimarySource`, `LessonMode`, `LessonPlayerProps`

## 5. Supabase RPCs & Edge Functions
- **Postgres RPCs:**
  - `admin_set_verified(target_user_id uuid, verified boolean)`
  - `get_for_you_lessons(p_user_id uuid default null, p_limit int default 30)`
  - `match_lessons(query_embedding extensions.vector(384), match_threshold float default 0.25, match_count int default 12)`
- **Supabase Edge Functions:**
  - `POST /functions/v1/embed-lesson` — body `{ lesson_id: string }` → embeds `title + description + tags + socratic_questions` with `Supabase.ai.Session('gte-small')` → updates `lessons.embedding`.
  - `POST /functions/v1/learn-search` — body `{ query: string, match_count?: number, mode?: string, verified_only?: boolean, user_id?: string | null }` → embeds query with `gte-small` → calls `match_lessons` → logs to `learning_queries` → returns `{ matches: LessonRecord[], agent_prompt: string }`.
- **Web Hub API Routes (`web/src/app/api/**`):**
  - `POST /api/auth/device/start` → `{ code, secret, verify_url }`
  - `POST /api/auth/device/approve` (authenticated Supabase session) → `{ ok: true }`
  - `GET /api/auth/device/poll?code=...&secret=...` → `{ status, token?, username?, avatar_url?, is_verified? }`
  - `GET /api/lessons?q=&mode=&verified=&tab=for_you|explore` → `{ lessons }`
  - `GET /api/lessons/[slug]` → `{ lesson }`
  - `POST /api/lessons/publish` (`Authorization: Bearer mw_...`) → uploads to `lessons-public`, upserts `lessons`, triggers `embed-lesson` Edge Function → `{ slug, url }`
  - `POST /api/learn/search` → proxies to Supabase Edge Function `learn-search` (with graceful Postgres full-text/tag fallback if Edge Function isn't deployed yet) → `{ matches, agent_prompt, source: "pgvector" | "fallback" }`.

## 6. Design Tokens (Nocturnal ASCII Pond + Pixel Frog Wizard)
- Gutters / Pond Void: `#050a0f` → `#08131b`
- Center Sheet: `#0b1117` (92% opacity, backdrop blur)
- Elevated Card: `#111a23`
- Border: `#1e2d3b` (accent hover `#2dd4bf66`)
- Text Primary: `#edf4f7` | Muted: `#869eb0`
- Accent Emerald/Moss: `#34d399` | Firefly Gold: `#fbbf24` | Wizard Indigo: `#6366f1`
- Asset drop-in paths (user may drop generated pixel art here): `web/public/assets/frog-wizard.png` (build SVG pixel-art fallback if `.png` not yet present so UI renders crisply immediately!).
