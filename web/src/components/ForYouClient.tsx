"use client";

import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, Search, Sparkles, X } from "lucide-react";
import { LessonCard } from "@/components/LessonCard";
import { CopyButton } from "@/components/CopyButton";
import { buildCustomTopicPrompt } from "@/lib/agent-prompt";
import type { LearnSearchResponse, LessonMode, LessonRecord } from "@/types/marimowiz";

interface ForYouClientProps {
  initialLessons: LessonRecord[];
  initialLikedIds: string[];
  initialSavedIds: string[];
  isSignedIn: boolean;
  dataSource: "supabase" | "showcase";
}

type ModeFilter = "all" | LessonMode;

const MODE_PILLS: Array<{ value: ModeFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "slides", label: "Slides" },
  { value: "app", label: "App" },
  { value: "notebook", label: "Notebook" },
];

export function ForYouClient({
  initialLessons,
  initialLikedIds,
  initialSavedIds,
  isSignedIn,
  dataSource,
}: ForYouClientProps) {
  const [lessons, setLessons] = useState<LessonRecord[]>(initialLessons);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [searchSource, setSearchSource] = useState<"pgvector" | "fallback" | null>(null);
  const [searching, setSearching] = useState(false);

  const [modeFilter, setModeFilter] = useState<ModeFilter>("all");
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  const [likedIds, setLikedIds] = useState<Set<string>>(() => new Set(initialLikedIds));
  const [savedIds, setSavedIds] = useState<Set<string>>(() => new Set(initialSavedIds));
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const runVectorSearch = async (q: string) => {
    const trimmed = q.trim();
    setActiveSearch(trimmed);
    if (!trimmed) {
      setLessons(initialLessons);
      setSearchSource(null);
      return;
    }

    setSearching(true);
    try {
      const res = await fetch("/api/learn/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: trimmed,
          match_count: 18,
          mode: modeFilter === "all" ? null : modeFilter,
          verified_only: verifiedOnly,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as LearnSearchResponse;
        setLessons(data.matches);
        setSearchSource(data.source);
      }
    } finally {
      setSearching(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runVectorSearch(searchQuery);
  };

  const clearSearch = () => {
    setSearchQuery("");
    setActiveSearch("");
    setSearchSource(null);
    setLessons(initialLessons);
  };

  const filteredLessons = useMemo(() => {
    return lessons.filter((lesson) => {
      if (modeFilter !== "all" && lesson.mode !== modeFilter) return false;
      if (verifiedOnly && !lesson.author?.is_verified) return false;
      return true;
    });
  }, [lessons, modeFilter, verifiedOnly]);

  const toggleLike = async (lessonId: string) => {
    const wasLiked = likedIds.has(lessonId);
    const nextLiked = new Set(likedIds);
    if (wasLiked) nextLiked.delete(lessonId);
    else nextLiked.add(lessonId);
    setLikedIds(nextLiked);

    setLessons((prev) =>
      prev.map((l) =>
        l.id === lessonId
          ? { ...l, likes_count: Math.max(0, l.likes_count + (wasLiked ? -1 : 1)) }
          : l
      )
    );

    if (!isSignedIn || lessonId.startsWith("showcase-")) {
      setToast(
        !isSignedIn
          ? "Preview toggled — sign in with GitHub to persist likes."
          : "Showcase preview liked!"
      );
      return;
    }

    const res = await fetch("/api/likes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lesson_id: lessonId }),
    });
    if (!res.ok) {
      // Revert optimistic update
      setLikedIds(likedIds);
      setLessons((prev) =>
        prev.map((l) =>
          l.id === lessonId
            ? { ...l, likes_count: Math.max(0, l.likes_count + (wasLiked ? 1 : -1)) }
            : l
        )
      );
      setToast("Could not save like right now.");
    }
  };

  const toggleSave = async (lessonId: string) => {
    const wasSaved = savedIds.has(lessonId);
    const nextSaved = new Set(savedIds);
    if (wasSaved) nextSaved.delete(lessonId);
    else nextSaved.add(lessonId);
    setSavedIds(nextSaved);

    setLessons((prev) =>
      prev.map((l) =>
        l.id === lessonId
          ? { ...l, saves_count: Math.max(0, l.saves_count + (wasSaved ? -1 : 1)) }
          : l
      )
    );

    if (!isSignedIn || lessonId.startsWith("showcase-")) {
      setToast(
        !isSignedIn
          ? "Preview toggled — sign in with GitHub to save to your Profile."
          : "Showcase preview bookmarked!"
      );
      return;
    }

    const res = await fetch("/api/saves", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lesson_id: lessonId }),
    });
    if (!res.ok) {
      setSavedIds(savedIds);
      setLessons((prev) =>
        prev.map((l) =>
          l.id === lessonId
            ? { ...l, saves_count: Math.max(0, l.saves_count + (wasSaved ? 1 : -1)) }
            : l
        )
      );
      setToast("Could not update bookmark right now.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Semantic Search Bar */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#edf4f7] sm:text-2xl">
              For You
            </h1>
            <p className="mt-1 text-xs text-[#869eb0] sm:text-sm">
              Ranked by your liked tags, verified educators, and semantic <code className="font-mono text-[#34d399]">pgvector</code> search.
            </p>
          </div>
          <span className="rounded border border-[#1e2d3b] bg-[#111a23] px-2.5 py-1 font-mono text-[10px] text-[#869eb0]">
            {searchSource === "pgvector"
              ? "pgvector · gte-small"
              : dataSource === "supabase"
                ? "Live Supabase Feed"
                : "Showcase Seed Feed"}
          </span>
        </div>

        {/* Semantic Search Input */}
        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="relative flex flex-1 items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#869eb0]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Semantic search lessons by concept, intuition, or topic..."
              className="w-full rounded-lg border border-[#1e2d3b] bg-[#111a23] py-2.5 pl-9 pr-9 text-sm text-[#edf4f7] placeholder:text-[#869eb0]/70 focus:border-[#34d399]/70 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={clearSearch}
                className="absolute right-2.5 rounded p-1 text-[#869eb0] hover:text-[#edf4f7]"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#34d399]/50 bg-[#34d399]/15 px-4 py-2 font-mono text-xs font-semibold text-[#34d399] hover:bg-[#34d399]/25 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {searching ? "Searching..." : "Search"}
          </button>
        </form>

        {/* Filter Pills: All | Slides | App | Notebook | Verified */}
        <div className="flex flex-wrap items-center gap-2">
          {MODE_PILLS.map((pill) => {
            const active = modeFilter === pill.value;
            return (
              <button
                key={pill.value}
                type="button"
                onClick={() => setModeFilter(pill.value)}
                className={`rounded-full border px-3 py-1 font-mono text-xs transition-colors ${
                  active
                    ? "border-[#34d399] bg-[#34d399]/18 text-[#34d399]"
                    : "border-[#1e2d3b] bg-[#111a23] text-[#869eb0] hover:border-[#2dd4bf]/45 hover:text-[#edf4f7]"
                }`}
              >
                {pill.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setVerifiedOnly((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 font-mono text-xs transition-colors ${
              verifiedOnly
                ? "border-[#34d399] bg-[#34d399]/18 text-[#34d399]"
                : "border-[#1e2d3b] bg-[#111a23] text-[#869eb0] hover:border-[#2dd4bf]/45 hover:text-[#edf4f7]"
            }`}
          >
            <BadgeCheck className="h-3.5 w-3.5" />
            Verified ✓
          </button>
        </div>
      </div>

      {/* Responsive 1 / 2 / 3-col Lesson Card Grid */}
      {filteredLessons.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredLessons.map((lesson) => (
            <LessonCard
              key={lesson.id}
              lesson={lesson}
              isLiked={likedIds.has(lesson.id)}
              isSaved={savedIds.has(lesson.id)}
              onToggleLike={toggleLike}
              onToggleSave={toggleSave}
              showSimilarity={Boolean(activeSearch)}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-[#fbbf24]/40 bg-[#111a23] p-6 text-center">
          <p className="text-sm font-medium text-[#edf4f7]">
            No published lessons match those filters yet.
          </p>
          <p className="mt-1 text-xs text-[#869eb0]">
            Have your coding agent build a fresh interactive Marimo lesson for{" "}
            <span className="font-mono text-[#fde68a]">
              &ldquo;{activeSearch || "this topic"}&rdquo;
            </span>
            !
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <CopyButton
              text={buildCustomTopicPrompt(activeSearch || "my topic")}
              label="Copy Custom Agent Prompt"
              variant="gold"
              size="md"
            />
            {activeSearch && (
              <button
                type="button"
                onClick={clearSearch}
                className="rounded-md border border-[#1e2d3b] bg-[#0b1117] px-3 py-2 font-mono text-xs text-[#869eb0] hover:text-[#edf4f7]"
              >
                Reset Search
              </button>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-lg border border-[#34d399]/40 bg-[#111a23] px-3.5 py-2 font-mono text-xs text-[#edf4f7] shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
