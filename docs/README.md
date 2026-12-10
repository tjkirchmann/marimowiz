# Socratic Marimo Studio — Documentation Index

Everything needed to kick off, build, steer, and ship **Socratic Marimo Studio** in 90 minutes with Codex + Supabase.

## Quick Start (at T-0)
1. Open [BATTLE_PLAN.md](./BATTLE_PLAN.md) and start the 5-minute console checklist (Supabase, GitHub OAuth, ElevenLabs capped key, Vercel).
2. Copy the prompt from [KICKOFF_PROMPT.md](./KICKOFF_PROMPT.md) and paste it straight into **Codex Desktop** in this directory.
3. If an agent starts drifting or over-engineering a subsystem, point it directly at the matching spec below.

## Document Map

| File | Purpose |
| :--- | :--- |
| [KICKOFF_PROMPT.md](./KICKOFF_PROMPT.md) | Self-contained T-0 prompt to paste directly into Codex Desktop |
| [BATTLE_PLAN.md](./BATTLE_PLAN.md) | Minute-by-minute T-0 to T-90 plan, console setup steps, and strict cut-line |
| [01-supabase-auth-rls.md](./01-supabase-auth-rls.md) | Database tables, GitHub OAuth rules, `gh auth`-style device login, RLS, FYP & Admin RPCs |
| [02-mcp-socratic-loop.md](./02-mcp-socratic-loop.md) | Dual-transport MCP server (`ui://` + localhost SSE), blocking `socratic_prompt`, privacy split, human-gated publish |
| [03-marimo-director-bridge.md](./03-marimo-director-bridge.md) | Zero-clutter embedded `host-theme.css`, vanilla `Open Marimo`, `director-bridge.html` deterministic scrubbing, WASM export |
| [04-elevenlabs-narration.md](./04-elevenlabs-narration.md) | ElevenLabs `/with-timestamps` cue compiler, SHA-256 caching, anti-slop script rules, Primary Sources finale |
| [05-player-and-web-ui.md](./05-player-and-web-ui.md) | Shared `LessonPlayer`, half-screen companion & Socratic queue UX, mobile-first Next.js Web Hub, Copy Agent Prompt |
| [TOPICS.md](./TOPICS.md) | 9 showcase lesson topics (≤ 20 slides each) across varied domains for seeding & stage demo |
