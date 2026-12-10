# T-0 to T-90 Hackathon Battle Plan

Designed for starting completely from zero at T-0 and having a live, battle-tested product ready to demo at minute 90.

---

## Minute 0–5: Console & Key Setup (Run in Parallel While Codex Scaffolds!)
Drop [KICKOFF_PROMPT.md](./KICKOFF_PROMPT.md) into Codex Desktop first, then immediately knock out these 4 browser tabs:

1. **Supabase Project**
   - Create a new project in Supabase Dashboard.
   - Copy into your local `.env.local` (and ready for Vercel):
     - `NEXT_PUBLIC_SUPABASE_URL`
     - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
     - `SUPABASE_SERVICE_ROLE_KEY`
2. **GitHub OAuth App** *(GitHub → Settings → Developer Settings → OAuth Apps → New)*
   - Homepage URL: `http://localhost:3000` *(add Vercel prod URL after first deploy)*
   - Authorization callback URL: `https://<your-project-ref>.supabase.co/auth/v1/callback`
   - Paste **Client ID** and **Client Secret** into **Supabase → Authentication → Providers → GitHub** and toggle ON.
   - Under **Supabase → Authentication → URL Configuration → Redirect URLs**, add:
     - `http://localhost:3000/**`
     - `https://*.vercel.app/**`
   - **Do NOT configure Email Magic Links** (built-in SMTP caps at 2 emails/hour).
3. **ElevenLabs API Key (Hard-Capped)**
   - Go to `elevenlabs.io/app/developers/api-keys` → Create API Key.
   - Scope: **Text-to-Speech only**.
   - Set **Custom Credit Quota** (e.g., `20,000`–`50,000` chars) so spend is hard-capped at the provider level.
4. **Vercel CLI**
   - Confirm `npx vercel whoami` works so `npx vercel --prod` takes ~30–45 seconds.

---

## Minute 5–20: Database + Live Deployed Skeleton
- Paste `supabase/schema.sql` into **Supabase SQL Editor** and run it (creates tables, triggers, RLS, `admin_set_verified`, `get_for_you_lessons`, and public `lessons-public` bucket).
- Start `web/` locally, click **Sign in with GitHub** once to create your `profiles` row, then promote yourself to admin in SQL Editor:
  ```sql
  update profiles
  set is_admin = true, is_verified = true
  where username = '<your-github-handle>';
  ```
- Run `npx vercel --prod` inside `web/` (with the 3 Supabase env vars configured).
- **Checkpoint (Minute 20):** You have a real HTTPS URL live on Vercel with working GitHub OAuth.

---

## Minute 20–45: Community Web Hub Complete
- `/` — `For You` & `Explore` tabs, search (`title`, `description`, `tags`), `Mode` & `Verified` filters, Like/Save, Share to X, and 1-click **`Copy Agent Prompt`** on every card.
- `/lesson/[slug]` — Shared `LessonPlayer` (WASM bundle + scrubbable `<audio>` + timed cues + `CC` toggle) + Warm-up Socratic Questions drawer/bottom-sheet + Primary Sources list + `Copy Agent Prompt` + raw `.py` download + Like/Save + Share to X + OpenGraph/Twitter metadata.
- `/device` — `gh auth login`-style device approval screen (`?code=MARA-7K2P`).
- `/admin` — Admin-only table to search users, toggle Verified Badge in 1 click, and delete/moderate lessons.
- Mobile responsive check (`< 640px` + half-screen `540px`).
- **Checkpoint (Minute 45):** Run `npx vercel --prod` and verify live web hub on both desktop & phone.

---

## Minute 45–70: MCP Server, Blocking Socratic Loop & Voiceover
- Build `mcp-server/` + bundled single-file `ui/`:
  - Dual transport: MCP Apps `ui://socratic/app.html` (Claude Desktop + Antigravity Desktop `aux_pane`) AND `http://127.0.0.1:<port>` SSE companion window (auto-opened for Codex Desktop).
  - Tools: `device_login`, `socratic_prompt` (blocking + 10s `notifications/progress` heartbeat), `build_lesson`, `pull_lesson`, `search_hub`, `prepare_publish` (human-gated).
  - App-only tools: `submit_socratic_answers`, `confirm_publish`, `open_vanilla_marimo`, `save_elevenlabs_config`.
  - ElevenLabs `/with-timestamps` compiler + SHA-256 cache + local char budget tracker.
- Register MCP server in `~/.codex/config.toml` (or `.codex/config.toml`) with **`tool_timeout_sec = 600`**.
- Verify `device_login` stays authenticated in `~/.socratic-marimo/auth.json`.

---

## Minute 70–82: Seed Killer Content & End-to-End Rehearsal
- Pick **3–4 topics** from [TOPICS.md](./TOPICS.md) (recommended: **Postgres RLS & MVCC** for the Supabase flex, **Attention `1/√d_k`**, and **Gimbal Lock vs. Quaternions** or **PID Controllers**).
- Build them through Codex + your real MCP loop and publish via your human-gated `Confirm & Publish` modal.
- Verify full stage loop on the live Vercel URL:
  1. GitHub login → circular avatar top-right
  2. `/admin` → toggle Verified badge → appears on feed & lesson page
  3. Like/Save → `For You` feed re-ranks
  4. Play recorded presentation on web (scrubbing + timed slide/highlight/widget + CC + Primary Sources)
  5. Click **`Copy Agent Prompt`** → paste into Codex → plug-and-play pull into `~/.socratic-marimo/cache/<slug>/` (zero repo clutter) → Socratic queue + trash/refuse + `Open Marimo` (vanilla!)

---

## Minute 82–90: Code Freeze & Stage Prep
- Final `npx vercel --prod`.
- **Hard code freeze at Minute 85.**
- Keep open for demo:
  1. Live Vercel hub tab (logged in + mobile preview ready)
  2. Codex Desktop window with MCP connected
  3. One pre-cached lesson locally in case venue Wi-Fi hiccups

---

## Strict Cut-Line (If Behind at Minute 65)
- **Never cut:** Blocking Socratic queue + trash/refuse + privacy strip; clean de-cluttered embedded Marimo + vanilla `Open Marimo`; ElevenLabs `/with-timestamps` voiceover w/ scrubbing + CC; GitHub OAuth + Device login; live Web Hub w/ FYP, Likes/Saves, Admin Verified badge, Share to X, and 1-click `Copy Agent Prompt`.
- **Safe to trim if tight:** Lock `director-bridge.html` cues to `slide` + `highlight` first (add `click`/`set_value` once those two are rock solid); if a specific lesson hits a Pyodide/WASM snag, gracefully render the narrated code/slide view on web while keeping full local Marimo pull working.
