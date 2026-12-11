"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink, Wand2 } from "lucide-react";
import { FrogWizardIcon } from "@/components/FrogWizardIcon";
import { CopyButton } from "@/components/CopyButton";
import { HomeSocraticDeck } from "@/components/HomeSocraticDeck";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { buildCustomTopicPrompt, buildPullLessonPrompt } from "@/lib/agent-prompt";
import type { LearnSearchResponse, LessonRecord } from "@/types/marimowiz";

interface HomeHeroClientProps {
  repoSlug: string;
}

const QUICK_CHIPS = [
  "How databases keep your data private",
  "Why AI attention balances scores",
  "How drones stay steady in the wind",
];

export function HomeHeroClient({ repoSlug }: HomeHeroClientProps) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<LearnSearchResponse | null>(null);
  const [submittedQuery, setSubmittedQuery] = useState("");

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
    <div className="space-y-6 pb-4">
      {/* 1. Simple, Jargon-Free "What do you want to learn?" Search Box */}
      <section className="rounded-2xl border border-[#1e2d3b] bg-[#111a23]/88 p-5 sm:p-6">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <FrogWizardIcon size={58} />
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-[#edf4f7] sm:text-3xl">
                What do you want to learn?
              </h1>
              <p className="mt-1 text-sm text-[#869eb0]">
                Search playable lessons below, or let your AI assistant build a hands-on lesson with you.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="w-full">
            <div className="flex items-center gap-2 rounded-lg border border-[#1e2d3b] bg-[#050a0f] p-1.5 transition-colors focus-within:border-[#2dd4bf]">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type any topic you're curious about..."
                className="w-full bg-transparent px-3 py-2 text-sm text-[#edf4f7] placeholder:text-[#869eb0]/70 focus:outline-none"
              />
              <button
                type="submit"
                disabled={searching || !query.trim()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#34d399] px-4 py-2 text-xs font-semibold text-[#050a0f] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {searching ? "Finding..." : "Find Lessons ↵"}
              </button>
            </div>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => runSearch(chip)}
                className="rounded-full border border-[#1e2d3b] bg-[#050a0f] px-3 py-1 text-xs text-[#869eb0] transition-colors hover:border-[#2dd4bf]/50 hover:text-[#edf4f7]"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Inline Matches + Friendly Custom Lesson Prompt */}
        {result && (
          <div className="mt-5 space-y-4 border-t border-[#1e2d3b] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#869eb0]">
                Lessons related to{" "}
                <span className="font-medium text-[#edf4f7]">&ldquo;{submittedQuery}&rdquo;</span>
              </span>
              <Link
                href="/for-you"
                className="text-xs font-medium text-[#34d399] hover:underline"
              >
                See all lessons →
              </Link>
            </div>

            {result.matches.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {result.matches.map((lesson: LessonRecord) => (
                  <div
                    key={lesson.slug}
                    className="flex flex-col justify-between rounded-xl border border-[#1e2d3b] bg-[#0b1117] p-3.5 transition-colors hover:border-[#2dd4bf]/45"
                  >
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="rounded border border-[#1e2d3b] bg-[#111a23] px-1.5 py-0.5 text-[10px] font-medium capitalize text-[#a5b4fc]">
                          {lesson.mode}
                        </span>
                        {typeof lesson.similarity === "number" && (
                          <span className="font-mono text-[10px] text-[#34d399]">
                            {Math.round(lesson.similarity * 100)}% relevant
                          </span>
                        )}
                      </div>
                      <Link
                        href={`/lesson/${lesson.slug}`}
                        className="text-sm font-semibold text-[#edf4f7] hover:text-[#34d399]"
                      >
                        {lesson.title}
                      </Link>
                      <p className="mt-1 line-clamp-2 text-xs text-[#869eb0]">
                        {lesson.description}
                      </p>
                      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[#869eb0]">
                        <span>@{lesson.author?.username ?? "marimowiz"}</span>
                        {lesson.author?.is_verified && <VerifiedBadge className="h-3 w-3" />}
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-2">
                      <Link
                        href={`/lesson/${lesson.slug}`}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-[#1e2d3b] bg-[#111a23] px-2.5 py-1.5 text-xs text-[#edf4f7] hover:border-[#2dd4bf]/45"
                      >
                        Open Lesson
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                      <CopyButton
                        text={buildPullLessonPrompt(lesson.slug)}
                        label="Open in AI"
                        size="sm"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#fbbf24]/45 bg-[#332609]/35 p-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5">
                <Wand2 className="mt-0.5 h-4 w-4 shrink-0 text-[#fbbf24]" />
                <div>
                  <p className="text-sm font-semibold text-[#fde68a]">
                    Want a fresh lesson built just for you?
                  </p>
                  <p className="mt-0.5 text-xs text-[#edf4f7]/80">
                    Copy this prompt and paste it into your AI assistant to learn &ldquo;{submittedQuery}&rdquo; interactively.
                  </p>
                </div>
              </div>
              <CopyButton
                text={result.agent_prompt || buildCustomTopicPrompt(submittedQuery)}
                label="Copy AI Prompt"
                variant="gold"
                size="md"
                className="shrink-0"
              />
            </div>
          </div>
        )}
      </section>

      {/* 2. The Interactive MarimoWiz Socratic Slideshow (Teaches the Problem, Fix, Features & Setup!) */}
      <HomeSocraticDeck repoSlug={repoSlug} />
    </div>
  );
}
