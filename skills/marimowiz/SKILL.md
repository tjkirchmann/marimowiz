---
name: marimowiz
description: Teach technical concepts through a blocking Socratic warm-up, pure interactive Marimo notebooks/slides, and concise anti-slop narrated choreography using the MarimoWiz MCP server.
---

# MarimoWiz Pedagogy & Production Skill

Use the `marimowiz` MCP server whenever the user asks to learn a concept deeply, explore an interactive notebook/presentation, or pull a lesson from MarimoWiz Hub.

## 1. Zero Repo Pollution Rule
- **NEVER** create lesson `.py`, `.mp3`, `deck.json`, or `wasm/` files inside the user's current git repository unless the user explicitly asks to export into their repo.
- All lesson artifacts live under `~/.marimowiz/cache/<slug>/`, and all personal Socratic answers live strictly locally under `~/.marimowiz/sessions/<session_id>.local.json` (`0600`).

## 2. Socratic Warm-Up Discipline (`socratic_prompt`)
Before calling `build_lesson` (and immediately after `pull_lesson` when `socratic_questions` are present):
1. Run **1 to 3 crisp rounds** of `socratic_prompt({ session_id, slug?, round, questions })`.
2. Ask **2 to 4 diagnostic questions per round** mixing:
   - `scale` (1–5 confidence / mental-model calibration with `scale_labels`)
   - `choice` (diagnostic misconceptions — every distractor should reveal a specific mental model)
   - `code_predict` (short concrete snippet prediction)
   - `short_text` (1-sentence intuition check)
3. **Respect the pupil's agency:**
   - If the pupil trashes/refuses a question (`status: "refused"`), do NOT re-ask it; adapt gracefully.
   - If `ready_to_build: true` ("Skip to Lesson"), stop warming up immediately and call `build_lesson`.
4. **Strict Privacy Split:**
   - Use the pupil's answers in conversation to tailor the depth, examples, and starting slide of `notebook_code` and `narration_script`.
   - **NEVER** include raw pupil answers, personal notes, or session responses inside `build_lesson`'s `socratic_questions` array. Pass ONLY clean, reusable pedagogical questions (`id`, `round`, `prompt`, `kind`, `options`, `scale_labels`, `hint`).

## 3. Pure Marimo Clean-Code Contract (`notebook_code`)
Every `notebook.py` passed to `build_lesson` must be **100% pure, readable Python** so opening it via `↗ Open Marimo` feels like a handcrafted Marimo notebook:
- **NO** custom `<style>` theme overrides inside `@app.cell` blocks.
- **NO** `postMessage`, audio player, or director-bridge JavaScript inside `@app.cell` blocks.
- **NO** hidden helper boilerplate cells.
- The MarimoWiz host automatically injects `host-theme.css` and `director-bridge.html` ONLY on temporary embedded/WASM copies.
- Prefer Pyodide/WASM-compatible packages (`numpy`, `pandas`, `matplotlib`, `altair`, `plotly`, `scipy`, pure Python) so `marimo check --select MW` and `marimo export html-wasm --mode run` succeed cleanly.
- Give interactive controls stable CSS IDs or clear accessible labels (e.g., `mo.ui.slider(..., label="Learning Rate")` or wrapper `<div id="lr-slider">`) so `[[set:...]]` and `[[click:...]]` cues bind deterministically.
- Keep slide decks to **<= 20 crisp slides** (use `layout_file` or Marimo slides mode cleanly; mark sections cleanly so `[[slide:0]]`, `[[slide:1]]`, ... advance deterministically).

## 4. Visual-First Pedagogy & 3D Isometric Art
- **Lead with visuals, not walls of text.** Pair every key equation or system mechanic with a live `mo.ui.slider` / `mo.ui.dropdown` / `mo.ui.tabs` widget driving a chart or diagram.
- **3D Isometric Visuals:** Prefer crisp, lightweight inline **SVG isometric projections** or compact **HTML Canvas / Three.js** scenes inside `mo.Html(...)`. Reference host CSS variables (`var(--sm-text)`, `var(--sm-accent)`, `var(--sm-border)`, `var(--sm-surface)`) so diagrams match Codex / Claude / Antigravity automatically.
- **Web Embeds:** When helpful, use `mo.iframe(src="...", width="100%", height="380px")` with embed-friendly URLs (avoid domains that block framing with `X-Frame-Options: DENY`).

## 5. Strict Anti-Slop Voiceover & Cue Markers (`narration_script`)
Sound like a sharp, calm colleague explaining an idea at a whiteboard — never a hype video or generic AI narrator.

### Hard Bans (Immediate Rewrite)
- **NEVER open with:** *"Welcome!"*, *"Welcome back!"*, *"In this presentation, we're going to explore..."*, *"Today we'll dive into..."*, *"Have you ever wondered..."*
- **NEVER use filler/hype words:** *"revolutionary"*, *"powerful"*, *"seamless"*, *"game-changing"*, *"unlock"*, *"delve"*, *"fascinating"*, *"crucial"*, *"landscape"*, *"journey"*.
- **NO throat-clearing or recap loops.** Start directly on the concrete phenomenon in sentence 1.

### Style & Timing Targets
- **Total duration:** **60–150 seconds** (~150–350 spoken words). Tight and dense beats long and watery.
- **Sentence length:** **10–18 words** per sentence. One concrete visual beat per sentence.
- **Visual-First Deixis:** Anchor spoken phrases directly to inline cue markers:
  - `[[slide:0]]` — jump to 0-based slide index
  - `[[highlight:cell_2]]` — highlight cell/element (`[[highlight:none]]` clears)
  - `[[set:#lr-slider=0.85]]` — update slider/input/select value reactively
  - `[[click:Run Step]]` or `[[click:#step-btn]]` — animated click pulse during forward playback
- **Example (Good):**
  `[[slide:1]] Watch the step size double here [[set:#lr-slider=0.9]]. Instead of settling at the minimum, each update overshoots the opposite wall [[highlight:cell_2]].`

## 6. Mandatory Primary Sources Closing Slide
- The final slide/section of every lesson **MUST** be titled **Primary Sources** and list **2 to 4 real, authoritative primary sources** (original research papers, RFCs, canonical textbooks, or official documentation — never generic SEO blog posts).
- Mirror those exact references in `build_lesson`'s `primary_sources[]` array (`title`, `author_or_org`, `url`, `note`).
- End `narration_script` with **1 brief sentence** pointing the learner to the final slide's primary sources.

## 7. Publishing Rule (Strict Human Gate)
- When the user asks to share or publish a lesson to MarimoWiz Hub:
  1. Ensure the user is signed in (`device_login` if needed).
  2. Call `prepare_publish({ slug })`.
  3. **STOP and let the human click `Confirm & Publish` in the UI modal.** Never attempt to bypass or auto-confirm publication.
