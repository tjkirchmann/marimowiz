# Doc 5: Shared Player, Half-Screen Companion & Mobile Web Hub UI Spec

## 1. Shared Design Language
- **Aesthetic:** Minimal, monochromatic, IDE-native—should feel like a built-in feature of Codex, Claude, or Antigravity rather than a third-party extension.
- **Surfaces:** Clean 1px hairline borders, crisp sans/mono typography, subtle muted controls, one restrained accent color (inherited from host CSS variables when inside MCP Apps).
- **Zero Fluff:** No marketing hero banners, no heavy drop shadows, no cluttered multi-row toolbars.

---

## 2. Shared Component: `packages/player/LessonPlayer.tsx`
Mounted identically in **BOTH** `web/app/lesson/[slug]` AND `mcp-server/ui/` so web recordings and locally pulled lessons share the exact same scrubbable orchestration.

### Props
- `iframeSrc: string` *(local embedded `marimo run` URL OR hosted `wasm_url`)*
- `audioUrl?: string | null`
- `deck: DeckJson` *(`duration_ms`, `mode`, `cues[]`, `captions[]`, `socratic_questions[]`, `primary_sources[]`)*
- `hostThemeVars?: Record<string, string>`
- `topBarLeft?: ReactNode` *(companion passes `↗ Open Marimo`; web passes back link)*
- `topBarRight?: ReactNode` *(circular avatar)*
- `onRequestPublish?: () => void` *(local companion only)*

### Deterministic Scrub Engine
- Drives off `<audio>` `timeupdate` + `requestAnimationFrame` (~30fps smooth scrubber) OR a virtual clock fallback when `audioUrl` is null.
- Computes `resolveStateAt(timeMs, deck.cues)`:
  - Scans all cues with `at_ms <= timeMs` to build `{ slide, highlight, widgets }`.
  - Posts `{ source: "socratic-player", type: "applyState", ...state, pulseClick }` to the iframe whenever state changes or user scrubs.
- Renders subtle vertical **cue tick marks** directly on the scrub rail so users can visually see every slide turn, highlight, and widget demo moment.
- Optional **Closed Captions** pill anchored cleanly at bottom-center of the canvas when `CC` is toggled ON.

---

## 3. Desktop Companion / Sidepanel UI (`mcp-server/ui/`)
Explicitly engineered for **half-screen desktop viewports (`480–760px`)** alongside Codex/Claude/Antigravity.

### Top Bar (44px)
- **Top-Left:** `↗ Open Marimo` button → invokes `open_vanilla_marimo({ slug })` to open **vanilla `marimo edit`** in a separate browser tab.
- **Center:** Quiet status pill (`Socratic · R1` or `Slides · 0:42 / 1:55`).
- **Top-Right:** **Circular Avatar (28px)**:
  - Logged out: subtle circular user outline icon → click triggers `device_login`.
  - Logged in: GitHub circular avatar + tiny verified check dot (if verified) → click opens compact popover with username, `Sign out`, ElevenLabs API key input (masked), voice selector, and session character budget bar.

### Socratic Queue Mode
- **Width ≥ 560px:** Slim **104px left vertical rail** listing posed questions (`○` pending · `●` active · `✓` answered) with hover `[🗑]` trash button; main pane shows active question card.
- **Width < 560px (tight half-screen):** Left rail collapses cleanly into a **single horizontally scrollable top pill strip** (`Q1 ✓`, `Q2 ●`, `Q3 ○`) so the question card keeps full width.
- **Surfing:** Click any item or press `↑`/`↓` to jump across questions in the queue (and review previous rounds).
- **Trashing / Refusing:** Clicking `[🗑]` removes that question block, records `{ id, status: "refused" }`, moves focus to the next item, and displays a 4-second `Undo` toast.
- **Bottom Action Row:** `[ ← Prev ]` `[ Next → ]` · `[ Skip to Lesson → ]` (`ready_to_build: true`) · `[ Submit ]`.

### Human-Gated Publish Modal
Triggered ONLY by `prepare_publish` or clicking `↑ Publish`:
- Shows lesson title, mode, WASM check status (`✓ WASM Ready` or warning), and a green privacy reassurance badge:
  > `✓ N Socratic questions included · Your personal answers are stripped`
- Single explicit **`Confirm & Publish`** button invokes app-only `confirm_publish`.

---

## 4. Mobile-First Web Hub (`web/`)
Built with responsive Tailwind (`< 640px` mobile, `640–1024px` half-screen/tablet, `> 1024px` desktop).

### `/` (Feed & Discovery)
- **Sticky Top Bar (52px):** Minimal wordmark (left), compact search bar (center/collapsible icon on mobile), circular GitHub avatar (right; `Sign in with GitHub` when logged out; popover links to `/admin` if `is_admin`).
- **Filter Row:** `For You` | `Explore` tabs + compact filter pills (`All`, `Slides`, `App`, `Notebook`, `Verified ✓`).
- **Responsive Card Grid:** `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4`.
- **Lesson Card:**
  - Title, crisp 1–2 line summary, mode badge, author circular avatar + username + **Verified Badge** checkmark.
  - Primary frictionless CTA: **1-click `Copy Agent Prompt`** button copying:
    ```text
    Use the socratic-marimo MCP server to pull and open lesson "<slug>" and start the Socratic warm-up with me.
    ```
    *(Shows instant `Copied!` feedback — zero local folder setup required!)*
  - Secondary row: Like button + count, Save bookmark + count, **Share to X** icon (`https://twitter.com/intent/tweet?text=...&url=...`).

### `/lesson/[slug]` (Recorded Presentation Page)
- Mounts shared `LessonPlayer` (WASM interactive presentation + scrubbable timed orchestration + CC).
  - On mobile (`< 640px`), scrubbable transport bar sticks cleanly to the bottom of the viewport with touch-sized `44px` controls.
- Action bar right below player:
  - Prominent **`Copy Agent Prompt`** button
  - **`Warm-up Questions (N)`** button → opens side drawer (desktop) / slide-up sheet (mobile) letting visitors interactively test themselves with the sanitized Socratic questions (client-side only)
  - **`Download .py`** (raw pure Python), **Like**, **Save**, **Share to X**
- **Primary Sources** section below with clean outbound citation cards.
- Next.js `generateMetadata` outputs crisp **OpenGraph & Twitter summary cards** (`title`, `description`, author, mode) so shared links render cleanly on X.

### `/device` (`gh auth login` Approval)
- Centered minimal card displaying `?code=MARA-7K2P` in monospace.
- If logged out: `Sign in with GitHub to approve` button (preserves `?code=` redirect).
- If logged in: shows circular GitHub avatar + **`Approve Coding Agent`** button → calls `POST /api/auth/device/approve` → shows `"Approved — you can close this tab and return to Codex."`

### `/admin` (RLS-Protected Admin Console)
- Server-side check redirects non-admins immediately to `/`.
- Clean two-tab minimal table:
  1. **Users**: Search by username, shows avatar, join date, and a **1-click Verified Badge toggle** (calls `admin_set_verified` RPC).
  2. **Lessons**: Search by title/slug, shows author + counts + 1-click delete/unpublish button.

---

## Redirect Guardrails
If an agent tries any of the following, redirect it here:
- Building two separate audio/scrub players for `web/` and `mcp-server/ui/` instead of sharing `packages/player`
- Breaking half-screen (`480–760px`) or mobile (`375px`) layouts with wide fixed sidebars or horizontal scrollbars
- Burying the `Copy Agent Prompt` button inside a submenu (it should be 1 click right on the card and lesson page!)
