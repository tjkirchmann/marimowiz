"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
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
  "How compound interest snowballs",
  "Why airplanes stay in the air",
  "How music chords create tension",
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
      {/* Calm "What do you want to learn?" Search Box */}
      <section className="rounded-lg border border-[#232830] bg-[#14171c]/90 p-5 sm:p-6">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <FrogWizardIcon size={54} />
            <div className="min-w-0">
              <h1 className="font-sans text-2xl font-semibold tracking-[-0.02em] text-[#fafafa] sm:text-3xl">
                What do you want to learn?
              </h1>
              <p className="mt-1 text-sm text-[#8f96a3]">
                Search playable lessons, or ask your assistant to build one with you.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="w-full">
            <div className="flex items-center gap-2 rounded-[4px] border border-[#232830] bg-[#0c0e11] p-1 transition-colors focus-within:border-[#3e4654]">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type any topic you're curious about..."
                className="w-full bg-transparent px-3 py-2 font-sans text-sm text-[#fafafa] placeholder:text-[#717882] focus:outline-none"
              />
              <button
                type="submit"
                disabled={searching || !query.trim()}
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-[4px] bg-[#fafafa] px-4 font-sans text-xs font-medium text-[#0c0e11] transition-colors hover:bg-[#e2e2e6] disabled:opacity-45"
              >
                {searching ? "Finding..." : "Find Lessons"}
              </button>
            </div>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => runSearch(chip)}
                className="rounded-[4px] border border-[#232830] bg-[#0e1014] px-2.5 py-1 font-sans text-xs text-[#8f96a3] transition-colors hover:border-[#363d48] hover:text-[#fafafa]"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Inline Matches + Calm Custom Lesson Prompt */}
        {result && (
          <div className="mt-5 space-y-4 border-t border-[#232830] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#8f96a3]">
                Lessons for{" "}
                <span className="font-medium text-[#fafafa]">&ldquo;{submittedQuery}&rdquo;</span>
              </span>
              <Link
                href="/for-you"
                className="text-xs font-medium text-[#a1a8b3] hover:text-[#fafafa]"
              >
                See all lessons →
              </Link>
            </div>

            {result.matches.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {result.matches.map((lesson: LessonRecord) => (
                  <div
                    key={lesson.slug}
                    className="flex flex-col justify-between rounded-md border border-[#232830] bg-[#0c0e11] p-3.5 transition-colors hover:border-[#363d48]"
                  >
                    <div>
                      <Link
                        href={`/lesson/${lesson.slug}`}
                        className="text-sm font-medium text-[#fafafa] hover:text-[#34d399]"
                      >
                        {lesson.title}
                      </Link>
                      <p className="mt-1 line-clamp-2 text-xs text-[#8f96a3]">
                        {lesson.description}
                      </p>
                      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[#7d8590]">
                        <span>@{lesson.author?.username ?? "marimowiz"}</span>
                        {lesson.author?.is_verified && <VerifiedBadge className="h-3 w-3" />}
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-2">
                      <Link
                        href={`/lesson/${lesson.slug}`}
                        className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-[4px] border border-[#2a303a] bg-[#14171c] px-2.5 text-xs text-[#d0d7de] hover:border-[#3e4654] hover:text-[#fafafa]"
                      >
                        Open
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                      <CopyButton
                        text={buildPullLessonPrompt(lesson.slug)}
                        label="Copy Prompt"
                        size="sm"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col justify-between gap-3 rounded-md border border-[#232830] bg-[#0c0e11] p-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-medium text-[#fafafa]">
                  Want a fresh lesson built just for you?
                </p>
                <p className="mt-0.5 text-xs text-[#8f96a3]">
                  Copy this prompt into your assistant to build a lesson on &ldquo;{submittedQuery}&rdquo;.
                </p>
              </div>
              <CopyButton
                text={result.agent_prompt || buildCustomTopicPrompt(submittedQuery)}
                label="Copy Prompt"
                variant="primary"
                size="md"
                className="shrink-0"
              />
            </div>
          </div>
        )}
      </section>

      {/* Interactive MarimoWiz Slideshow */}
      <HomeSocraticDeck repoSlug={repoSlug} />
    </div>
  );
}
