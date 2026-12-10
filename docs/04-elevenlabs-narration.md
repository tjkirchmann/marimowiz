# Doc 4: ElevenLabs Alignment Compiler & Anti-Slop Editorial Spec

## 1. Cost Control & Community Economics
- **Provider Cap:** User sets a **Custom Credit Quota** (hard cap) and **TTS-only scope** in ElevenLabs Console (`elevenlabs.io/app/developers/api-keys`).
- **Local Budget Guard:** MCP server tracks session character count in `~/.socratic-marimo/config.json` (`max_chars_budget`, `chars_used`) and blocks calls before exceeding the local cap.
- **SHA-256 Audio Cache:** Before calling ElevenLabs, hash `sha256(voice_id + ":" + model_id + ":" + clean_text)` and check `~/.socratic-marimo/cache/_audio/<hash>.json`. Editing layout/CSS or re-opening a lesson costs **\$0**.
- **Shared Community Audio:** On publish, the pre-rendered `audio.mp3` + compiled `deck.json` upload to Supabase Storage. Every viewer on the Web Hub and everyone who runs `pull_lesson` gets full voiceover + captions + timed orchestration for **\$0**.

---

## 2. Inline Cue Markup & Alignment Compiler

### Supported Markers in `narration_script`
- `[[slide:0]]` — jump to 0-based slide index `0`
- `[[highlight:cell_2]]` — highlight cell/code block `cell_2` (`[[highlight:none]]` clears)
- `[[click:#run-btn]]` or `[[click:Step Forward]]` — animated click on selector or button label
- `[[set:#lr-slider=0.85]]` — set slider/input/select value

### Compilation Algorithm (Deterministic, 1 API Call)
1. **Parse & Strip Markers:**
   Scan `narration_script` with `/\[\[(slide|highlight|click|set):([^\]]+)\]\]/g`:
   - Build `clean_text` with all markers removed (collapsing double spaces cleanly).
   - Record each marker as `{ type, rawArg, charIndex }` using the exact index in `clean_text` where it appeared.
2. **Call ElevenLabs With Timestamps:**
   - Endpoint: `POST https://api.elevenlabs.io/v1/text-to-speech/${voice_id}/with-timestamps`
   - Headers: `xi-api-key: <api_key>`, `Content-Type: application/json`
   - Body:
     ```json
     {
       "text": "<clean_text>",
       "model_id": "eleven_turbo_v2_5"
     }
     ```
     *(Use `eleven_turbo_v2_5` for low latency & lower credit cost; fallback `eleven_multilingual_v2`.)*
3. **Map Markers → Exact Millisecond Cues:**
   - ElevenLabs returns `audio_base64` (decode → `audio.mp3`) and `alignment`:
     - `characters: string[]`
     - `character_start_times_seconds: number[]` *(or `char_start_times_ms` depending on SDK/raw response — handle both!)*
     - `character_end_times_seconds: number[]` *(or `char_durations_ms`)*
   - For each recorded marker, clamp `idx = Math.min(charIndex, startTimesMs.length - 1)` and compute `at_ms = Math.round(startTimesMs[idx])`.
   - Normalize into `cues[]`:
     ```json
     [
       { "at_ms": 0, "type": "slide", "target": "0" },
       { "at_ms": 4120, "type": "highlight", "target": "cell_1" },
       { "at_ms": 8450, "type": "set_value", "target": "#lr-slider", "value": "0.85" },
       { "at_ms": 11200, "type": "click", "target": "Run Step" }
     ]
     ```
4. **Derive Closed Captions (`captions[]`):**
   - Group `characters` into natural words, then bundle words into readable caption chunks (**6–10 words** or terminating on `.`, `?`, `!`, `;`).
   - Output: `captions: [{ start_ms, end_ms, text }]`.
5. **Fallback Without Key (Offline / No Key Set):**
   - If the user hasn't entered an ElevenLabs key yet, still compile `deck.json` cleanly using an estimated ~150 WPM silent timer (`audio_url: null`) so slide transitions, highlights, widget choreography, and captions still work during testing!

---

## 3. Anti-Slop Editorial & Narration Rules (Strict — Put in `SKILL.md`)

**Goal:** Scripts must sound like a sharp, calm colleague explaining an idea at a whiteboard—never an AI narrator or YouTube hype intro.

### Hard Bans (Immediate Rejection)
- **NO openings like:** *"Welcome!"*, *"Welcome back!"*, *"In this presentation, we're going to explore..."*, *"Today we'll dive into..."*, *"Have you ever wondered..."*
- **NO grandstanding / filler adjectives:** *"revolutionary"*, *"powerful"*, *"seamless"*, *"game-changing"*, *"unlock"*, *"delve"*, *"fascinating"*, *"crucial"*, *"landscape"*, *"journey"*.
- **NO summarizing what you're about to say, then saying it, then summarizing it again.** Start directly on the concept in sentence 1.

### Style Targets
- **Duration:** **60–150 seconds total** (~150–350 spoken words) for ≤ 20 slides. Concise beats exhaustive.
- **Sentence Length:** 10–18 words per spoken sentence. One concrete thought per beat.
- **Visual-First Deixis:** Anchor words directly to on-screen motion:
  - *Bad:* "Gradient descent is a powerful optimization algorithm that iteratively updates parameters to minimize a loss function."
  - *Good:* "Watch the step size double here `[[set:#lr=0.9]]`. Instead of settling at the bottom, each update overshoots the opposite wall."
- **Mandatory Primary Sources Finale:**
  - The final slide/section MUST be titled **Primary Sources** with 2–4 real, foundational references (original papers, RFCs, textbooks, or official docs — never generic SEO blog posts).
  - Mirror them in `deck.json` → `primary_sources[]`:
    ```json
    [
      {
        "title": "Attention Is All You Need",
        "author_or_org": "Vaswani et al. (2017)",
        "url": "https://arxiv.org/abs/1706.03762",
        "note": "Section 3.2.1 derives the 1/sqrt(d_k) scaling factor."
      }
    ]
    ```
  - Spoken closing line: 1 brief sentence pointing to the primary sources (e.g., *"For the full proof, start with Vaswani Section 3.2.1 linked on this final slide."*).

---

## Redirect Guardrails
If an agent generates verbose, hype-filled narration, forgets SHA-256 caching, hardcodes fake timings instead of `/with-timestamps`, or omits `primary_sources[]`, redirect it here.
