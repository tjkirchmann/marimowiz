# Doc 3: Marimo Clean-Code, Chrome-Stripping & Director Bridge Spec

## 1. Clean-Code Contract (Zero Boilerplate in Cells)
Every `notebook.py` must be **100% pure, readable lesson code**:
- **NO** custom `<style>` theme overrides inside `@app.cell` blocks.
- **NO** `postMessage` or voiceover player JavaScript inside `@app.cell` blocks.
- **NO** hidden helper cells cluttering the notebook when opened in vanilla Marimo.

### How We Keep `.py` Pure While Still Styling & Orchestrating
- **Embedded Local Run (`LessonPlayer`):** Launch Marimo via a temporary runner copy (or isolated config dir) that points `marimo.App(css_file=..., html_head_file=...)` to:
  - `marimo-assets/host-theme.css`
  - `marimo-assets/director-bridge.html`
- **WASM Export (`prepare_publish`):** Copy `notebook.py` to `/tmp/socratic-export-<slug>/`, inject `css_file` + `html_head_file` on the **temp copy only**, run `marimo export html-wasm --mode run`, and upload BOTH the exported `wasm/` AND the untouched original `notebook.py`.
- **`Open Marimo` Button (Top-Left):** Launches **plain vanilla `marimo edit ~/.socratic-marimo/cache/<slug>/notebook.py`** with NO `host-theme.css` and NO stripping—full native Marimo editor in a separate browser tab.

---

## 2. `marimo-assets/host-theme.css` (Embedded Player ONLY)
Marimo's default UI has heavy chrome that feels noisy inside a half-screen companion panel or web card. `host-theme.css` must:
1. **Strip Marimo Chrome (Embedded Only)**:
   - Hide top header/app chrome, footer status/attribution bars, floating corner action buttons (run/settings/share/notebook-menu), and sidebar/outline toggles.
   - Keep Reveal.js slide arrows subtle/minimal (and hidden during auto-playback if desired, visible on hover).
2. **Adapt Dynamically to Host Coding Agent Theme**:
   - Define clean CSS custom properties (`--sm-bg`, `--sm-surface`, `--sm-text`, `--sm-muted`, `--sm-border`, `--sm-accent`, `--sm-font-sans`, `--sm-font-mono`) with crisp light/dark defaults.
   - `director-bridge.html` updates these CSS variables live whenever `LessonPlayer` sends `{ type: "theme", vars }`.
   - Style `.reveal-viewport`, code blocks, sliders, buttons, and cards using those variables so embedded Marimo blends seamlessly into Codex / Claude / Antigravity.
3. **Half-Screen Ergonomics (`480–760px`)**:
   - Prevent horizontal overflow (`overflow-x: hidden`), keep content padding tight (`12px–20px`), and ensure charts/SVGs scale fluidly (`max-width: 100%; height: auto;`).
4. **Choreography Visuals**:
   - `.socratic-highlight`: crisp 2px accent ring + subtle glow (`box-shadow: 0 0 0 2px var(--sm-accent), 0 0 0 5px color-mix(in srgb, var(--sm-accent) 20%, transparent); border-radius: 8px; transition: box-shadow 180ms ease;`).
   - `.socratic-cursor`: tiny animated ripple dot shown momentarily when a `click` cue fires.

---

## 3. `marimo-assets/director-bridge.html` (Deterministic Scrubbing)
Injected into `<head>` ONLY in embedded `marimo run` and `html-wasm` builds.

### Why Deterministic `applyState(t)` Matters
Scrubbing backward, jumping to `1:14`, or replaying must always leave Marimo in the **exact right slide, highlight, and widget state**. Never rely on one-shot `setTimeout` chains!

### `postMessage` Protocol (`LessonPlayer` ↔ `director-bridge.html`)
1. **Child → Parent (on mount / Pyodide ready):**
   ```json
   { "source": "socratic-director", "type": "ready" }
   ```
2. **Parent → Child (`theme`):**
   ```json
   { "source": "socratic-player", "type": "theme", "vars": { "--sm-bg": "#111", "--sm-text": "#eee", "--sm-accent": "#3b82f6" } }
   ```
3. **Parent → Child (`applyState` — sent on every cue boundary AND on every scrub):**
   ```json
   {
     "source": "socratic-player",
     "type": "applyState",
     "slide": 2,
     "highlight": "cell_2",
     "widgets": { "#lr-slider": 0.85 },
     "pulseClick": null
   }
   ```
   - **`slide`**: Calls `window.Reveal?.slide(slide, 0)` in Slides mode; in App/Notebook mode, smoothly scrolls to `[data-slide-index="${slide}"]` or the corresponding cell.
   - **`highlight`**: Removes `.socratic-highlight` from previous element; resolves `target` by `[data-cell-id]`, `#<target>`, or nth cell index (`cell_0`, `cell_1`, ...); applies `.socratic-highlight` and calls `scrollIntoView({ behavior: "smooth", block: "center" })`. (`null` or `"none"` clears.)
   - **`widgets`**: For each `[selectorOrLabel, value]`, finds the `<input>` / `<select>` / Marimo slider by CSS selector or accessible label, sets value via the native prototype setter (`Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set`), and dispatches `new Event("input", { bubbles: true })` + `new Event("change", { bubbles: true })` so Marimo's React runtime triggers reactive Python re-execution!
   - **`pulseClick`**: Only set when crossing a `click` cue *forward* during active playback (not when scrubbing backward). Finds button/tab by selector or exact text match, flashes `.socratic-cursor` ripple at its bounding-box center, and calls `.click()`.

---

## 4. Visual Pedagogy, 3D Isometric Art & Web Embeds
In `skills/socratic-marimo/SKILL.md`:
- **Prefer Visuals Over Walls of Text**: Lead with interactive Altair / Plotly / Matplotlib charts and reactive `mo.ui.slider` / `mo.ui.dropdown` / `mo.ui.tabs` controls.
- **3D Isometric Visuals**: Use clean, lightweight **inline SVG isometric projections** or compact **Three.js / HTML Canvas** blocks via `mo.Html(...)`, inheriting `--sm-text` / `--sm-accent` / `--sm-border` so they match the IDE theme automatically.
- **Web Content Embeds**: Marimo supports web embeds natively via `mo.iframe(src="...", width="100%", height="380px")` and `mo.Html(...)`. Prefer embed-friendly URLs (avoid sites sending `X-Frame-Options: DENY`).
- **WASM Compatibility**: Stick to Pyodide-compatible packages (`numpy`, `pandas`, `matplotlib`, `altair`, `plotly`, `scipy`, pure Python) whenever possible; `prepare_publish` runs `marimo check notebook.py --select MW` automatically.

---

## Redirect Guardrails
If an agent tries any of the following, redirect it here:
- Putting CSS/JS theme hacks inside `@app.cell` Python blocks
- Stripping Marimo's UI when the user clicks `Open Marimo` (must stay vanilla!)
- Using one-shot `setTimeout` triggers instead of deterministic `applyState(t)` scrubbing
- Mutating `input.value = x` without calling the native prototype setter + dispatching `input`/`change` events (Marimo's React UI will ignore it!)
