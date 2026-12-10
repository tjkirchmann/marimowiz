"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ExternalLink,
  KeyRound,
  Search,
  Sparkles,
  Terminal,
  Volume2,
  Wand2,
} from "lucide-react";
import { FrogWizardIcon } from "@/components/FrogWizardIcon";
import { CopyButton } from "@/components/CopyButton";
import { AnimatedWalkthrough } from "@/components/AnimatedWalkthrough";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { buildCustomTopicPrompt, buildPullLessonPrompt } from "@/lib/agent-prompt";
import type { LearnSearchResponse, LessonRecord } from "@/types/marimowiz";

interface HomeHeroClientProps {
  repoSlug: string;
}

const QUICK_CHIPS = [
  "How Postgres Row-Level Security & MVCC work",
  "Why Attention divides by sqrt(d_k)",
  "Gimbal Lock vs. Quaternions in 3D",
];

const ELEVENLABS_CONFIG_SNIPPET = `{
  "elevenlabs_api_key": "sk_...",
  "max_chars_budget": 25000
}`;

export function HomeHeroClient({ repoSlug }: HomeHeroClientProps) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<LearnSearchResponse | null>(null);
  const [submittedQuery, setSubmittedQuery] = useState("");

  const installCommand = `curl -fsSL https://raw.githubusercontent.com/${repoSlug}/main/install.sh | bash`;

  const runSearch = async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) return;
    setQuery(trimmed);
    setSubmittedQuery(trimmed);
    setSearching(true);
    try {
      const res = await fetch("/api/learn/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmed, match_count: 4 }),
      });
      if (res.ok) {
        const data = (await res.json()) as LearnSearchResponse;
        setResult(data);
      } else {
        setResult({
          matches: [],
          agent_prompt: buildCustomTopicPrompt(trimmed),
          source: "fallback",
        });
      }
    } catch {
      setResult({
        matches: [],
        agent_prompt: buildCustomTopicPrompt(trimmed),
        source: "fallback",
      });
    } finally {
      setSearching(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(query);
  };

  return (
    <div className="space-y-10 pb-6">
      {/* 1. Focal Hero: Pixel Frog Wizard + "What do you want to learn?" */}
      <section className="rounded-2xl border border-[#1e2d3b] bg-[#111a23]/85 p-5 sm:p-8">
        <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
          <div className="mb-3 flex h-20 w-20 items-center justify-center rounded-2xl border border-[#2dd4bf]/30 bg-[#0b1117] shadow-[0_0_32px_rgba(52,211,153,0.12)]">
            <FrogWizardIcon size={68} />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#34d399]/35 bg-[#34d399]/10 px-3 py-0.5 font-mono text-[11px] text-[#34d399]">
            <Sparkles className="h-3 w-3" />
            Socratic MCP Studio · Pure Marimo Notebooks
          </span>

          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#edf4f7] sm:text-4xl">
            What do you want to learn?
          </h1>
          <p className="mt-2 max-w-xl text-sm text-[#869eb0]">
            Search community interactive Marimo lessons with <code className="font-mono text-[#34d399]">pgvector</code>, or copy a 1-click prompt to build a tailored Socratic lesson right inside Codex, Claude, or Antigravity.
          </p>

          {/* Sleek Dark Chat Text Box */}
          <form onSubmit={handleSubmit} className="mt-5 w-full">
            <div className="flex items-center gap-2 rounded-xl border border-[#1e2d3b] bg-[#0b1117] p-1.5 transition-colors focus-within:border-[#34d399]/70">
              <Search className="ml-2.5 h-4 w-4 shrink-0 text-[#869eb0]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. How Postgres MVCC snapshots & RLS policies work..."
                className="w-full bg-transparent px-1 py-2 text-sm text-[#edf4f7] placeholder:text-[#869eb0]/70 focus:outline-none"
              />
              <button
                type="submit"
                disabled={searching || !query.trim()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#34d399]/50 bg-[#34d399]/18 px-3.5 py-2 font-mono text-xs font-semibold text-[#34d399] transition-colors hover:bg-[#34d399]/28 disabled:opacity-50"
              >
                {searching ? "Searching..." : "Explore"}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>

          {/* 3 Clickable Quick-Topic Chips */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => runSearch(chip)}
                className="rounded-full border border-[#1e2d3b] bg-[#0b1117]/90 px-3 py-1 font-mono text-[11px] text-[#869eb0] transition-colors hover:border-[#34d399]/55 hover:text-[#edf4f7]"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Inline Semantic Matches + Gold Custom Agent Prompt Card */}
        {result && (
          <div className="mt-6 space-y-4 border-t border-[#1e2d3b] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs text-[#869eb0]">
                Results for <span className="text-[#edf4f7]">&ldquo;{submittedQuery}&rdquo;</span>
              </span>
              <span className="rounded border border-[#1e2d3b] bg-[#0b1117] px-2 py-0.5 font-mono text-[10px] text-[#34d399]">
                {result.source === "pgvector" ? "pgvector · gte-small" : "instant semantic match"}
              </span>
            </div>

            {result.matches.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {result.matches.map((lesson: LessonRecord) => (
                  <div
                    key={lesson.slug}
                    className="flex flex-col justify-between rounded-xl border border-[#1e2d3b] bg-[#0b1117] p-3.5 transition-colors hover:border-[#2dd4bf]/45"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded border border-[#6366f1]/40 bg-[#6366f1]/15 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#a5b4fc]">
                            {lesson.mode}
                          </span>
                          {typeof lesson.similarity === "number" && (
                            <span className="rounded border border-[#34d399]/35 bg-[#34d399]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#34d399]">
                              {Math.round(lesson.similarity * 100)}% match
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 font-mono text-[11px] text-[#869eb0]">
                          <span>@{lesson.author?.username ?? "marimowiz"}</span>
                          {lesson.author?.is_verified && <VerifiedBadge className="h-3 w-3" />}
                        </div>
                      </div>

                      <h3 className="mt-2 line-clamp-1 text-sm font-semibold text-[#edf4f7]">
                        {lesson.title}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-xs text-[#869eb0]">
                        {lesson.description}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Link
                        href={`/lesson/${lesson.slug}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[#1e2d3b] bg-[#111a23] px-2.5 py-1.5 font-mono text-xs text-[#edf4f7] hover:border-[#34d399]/60"
                      >
                        Open Lesson
                        <ExternalLink className="h-3 w-3 text-[#34d399]" />
                      </Link>
                      <CopyButton
                        text={buildPullLessonPrompt(lesson.slug)}
                        label="Copy Agent Prompt"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Gold-accented Custom Interactive Lesson Card */}
            <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#fbbf24]/45 bg-[#fbbf24]/[0.07] p-4 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-[#fde68a]">
                  <Wand2 className="h-3.5 w-3.5 text-[#fbbf24]" />
                  Build a custom interactive lesson in your coding agent
                </div>
                <p className="text-xs text-[#cbd5e1]">
                  Paste this into Codex, Claude Desktop, or Antigravity to trigger a private Socratic warm-up and compile a custom Marimo notebook for{" "}
                  <span className="font-mono text-[#fde68a]">&ldquo;{submittedQuery}&rdquo;</span>.
                </p>
              </div>
              <CopyButton
                text={result.agent_prompt || buildCustomTopicPrompt(submittedQuery)}
                label="Copy Agent Prompt"
                variant="gold"
                size="md"
                className="shrink-0"
              />
            </div>
          </div>
        )}
      </section>

      {/* 2. Problem -> Fix 2-Card Scannable Bento */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-[#1e2d3b] bg-[#111a23]/80 p-5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-rose-300/90">
            The Problem
          </span>
          <h2 className="mt-1.5 text-base font-semibold text-[#edf4f7]">
            Passive walls of LLM text don&apos;t stick.
          </h2>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#869eb0]">
            <li>• Agents dump 800 words of unverified prose before checking what you already know.</li>
            <li>• Generated notebooks pollute your git repo with throwaway files and theme hacks.</li>
            <li>• Static explanations hide parameter intuition you only feel by dragging a live slider.</li>
          </ul>
        </div>

        <div className="rounded-xl border border-[#34d399]/35 bg-[#111a23]/80 p-5">
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#34d399]">
            The MarimoWiz Fix
          </span>
          <h2 className="mt-1.5 text-base font-semibold text-[#edf4f7]">
            Blocking Socratic intuition + scrubbable Marimo visuals.
          </h2>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#cbd5e1]">
            <li>• Adaptive Socratic warm-up pauses the agent; private answers never leave <code className="font-mono text-[#34d399]">~/.marimowiz/</code>.</li>
            <li>• 100% pure Marimo Python cells + deterministic ElevenLabs voiceover &amp; widget choreography.</li>
            <li>• Strict human-gated <span className="font-mono text-[#fde68a]">Confirm &amp; Publish</span> shares WASM lessons &amp; primary sources to the Hub.</li>
          </ul>
        </div>
      </section>

      {/* 3. 1-Line Terminal Setup + ElevenLabs Voiceover Setup */}
      <section className="space-y-4 rounded-2xl border border-[#1e2d3b] bg-[#111a23]/85 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#34d399]">
              <Terminal className="h-3.5 w-3.5" />
              2-Minute Local MCP Setup
            </span>
            <h2 className="mt-1 text-lg font-semibold text-[#edf4f7]">
              Connect Codex, Claude Desktop, or Antigravity
            </h2>
          </div>
          <Link
            href="/device"
            className="rounded-md border border-[#1e2d3b] bg-[#0b1117] px-3 py-1.5 font-mono text-xs text-[#869eb0] hover:border-[#34d399]/60 hover:text-[#edf4f7]"
          >
            Approve Device Code →
          </Link>
        </div>

        {/* 1-Line Terminal Installer */}
        <div className="flex flex-col justify-between gap-2 rounded-xl border border-[#1e2d3b] bg-[#0b1117] p-3 sm:flex-row sm:items-center">
          <code className="overflow-x-auto whitespace-nowrap font-mono text-xs text-[#34d399]">
            {installCommand}
          </code>
          <CopyButton text={installCommand} label="Copy Command" className="shrink-0" />
        </div>

        {/* 3 Micro-steps for Codex / Claude / Antigravity */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-[#1e2d3b] bg-[#0b1117] p-3.5">
            <div className="font-mono text-[11px] font-semibold text-[#34d399]">
              1. Register MCP Server
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#869eb0]">
              Installer wires <code className="font-mono text-[#edf4f7]">marimowiz</code> into Codex (<code className="font-mono">tool_timeout_sec = 600</code>), Claude Desktop, and Antigravity.
            </p>
          </div>
          <div className="rounded-lg border border-[#1e2d3b] bg-[#0b1117] p-3.5">
            <div className="font-mono text-[11px] font-semibold text-[#34d399]">
              2. Sign In via GitHub
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#869eb0]">
              Ask your agent to run <code className="font-mono text-[#edf4f7]">device_login</code> — approves with a 1-click <code className="font-mono">gh auth</code> code stored in <code className="font-mono">~/.marimowiz/auth.json</code>.
            </p>
          </div>
          <div className="rounded-lg border border-[#1e2d3b] bg-[#0b1117] p-3.5">
            <div className="font-mono text-[11px] font-semibold text-[#34d399]">
              3. Paste Any Lesson Prompt
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#869eb0]">
              Click <span className="text-[#edf4f7]">Copy Agent Prompt</span> on any card in{" "}
              <Link href="/for-you" className="text-[#34d399] underline-offset-2 hover:underline">
                For You
              </Link>{" "}
              and launch straight into the Socratic warm-up.
            </p>
          </div>
        </div>

        {/* ElevenLabs Voiceover Setup Block */}
        <div className="rounded-xl border border-[#6366f1]/35 bg-[#0b1117] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-[#a5b4fc]" />
              <h3 className="font-mono text-xs font-semibold text-[#edf4f7]">
                ElevenLabs Voiceover Setup <span className="font-normal text-[#869eb0]">(Optional · Budget-Capped)</span>
              </h3>
            </div>
            <a
              href="https://elevenlabs.io/app/developers/api-keys"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[11px] text-[#a5b4fc] hover:text-[#edf4f7]"
            >
              <KeyRound className="h-3 w-3" />
              Create Scoped Key
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-[1.25fr_1fr]">
            <ol className="space-y-2 text-xs leading-relaxed text-[#869eb0]">
              <li>
                <span className="font-mono text-[#edf4f7]">1.</span> Open{" "}
                <a
                  href="https://elevenlabs.io/app/developers/api-keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[#34d399] underline-offset-2 hover:underline"
                >
                  elevenlabs.io/app/developers/api-keys
                </a>{" "}
                and create a <strong className="text-[#edf4f7]">Text-to-Speech only</strong> API key with a{" "}
                <strong className="text-[#edf4f7]">Custom Credit Quota</strong> hard cap (e.g., <code className="font-mono text-[#fde68a]">25,000</code> chars).
              </li>
              <li>
                <span className="font-mono text-[#edf4f7]">2.</span> Paste it in the Companion UI&apos;s top-right avatar popover, or save it directly to{" "}
                <code className="font-mono text-[#edf4f7]">~/.marimowiz/config.json</code> (<code className="font-mono">0600</code>).
              </li>
            </ol>

            <div className="flex flex-col justify-between rounded-lg border border-[#1e2d3b] bg-[#111a23] p-2.5">
              <div className="flex items-center justify-between border-b border-[#1e2d3b] pb-1.5">
                <span className="font-mono text-[10px] text-[#869eb0]">
                  ~/.marimowiz/config.json
                </span>
                <CopyButton
                  text={ELEVENLABS_CONFIG_SNIPPET}
                  label="Copy JSON"
                  variant="ghost"
                  className="px-2 py-0.5 text-[10px]"
                />
              </div>
              <pre className="mt-1.5 overflow-x-auto font-mono text-[11px] leading-relaxed text-[#a7f3d0]">
                <code>{ELEVENLABS_CONFIG_SNIPPET}</code>
              </pre>
            </div>
          </div>

          <p className="mt-3 border-t border-[#1e2d3b] pt-2.5 font-mono text-[11px] text-[#34d399]/90">
            ✓ SHA-256 local caching + shared community .mp3 hosting keeps community playback $0 — and a deterministic silent-timer fallback works even without a key.
          </p>
        </div>
      </section>

      {/* 4. Interactive 4-Beat Animated Walkthrough */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#fbbf24]">
              See How It Flows
            </span>
            <h2 className="mt-0.5 text-lg font-semibold text-[#edf4f7]">
              From Socratic intuition check to published WASM lesson
            </h2>
          </div>
          <Link
            href="/for-you"
            className="hidden font-mono text-xs text-[#34d399] hover:underline sm:inline-flex sm:items-center sm:gap-1"
          >
            Browse For You <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <AnimatedWalkthrough />
      </section>
    </div>
  );
}
