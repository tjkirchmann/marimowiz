"use client";

import { useEffect, useMemo, useState } from "react";
import { BadgeCheck, Search, X } from "lucide-react";
import { LessonCard } from "@/components/LessonCard";
import { CopyButton } from "@/components/CopyButton";
import { buildCustomTopicPrompt } from "@/lib/agent-prompt";
import type { LearnSearchResponse, LessonRecord } from "@/types/marimowiz";

interface ForYouClientProps {
  initialLessons: LessonRecord[];
  initialLikedIds: string[];
  initialSavedIds: string[];
  isSignedIn: boolean;
  dataSource: "supabase" | "showcase";
}

export function ForYouClient({
  initialLessons,
  initialLikedIds,
  initialSavedIds,
  isSignedIn,
}: ForYouClientProps) {
  const [lessons, setLessons] = useState<LessonRecord[]>(initialLessons);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  const [likedIds, setLikedIds] = useState<Set<string>>(() => new Set(initialLikedIds));
  const [savedIds, setSavedIds] = useState<Set<string>>(() => new Set(initialSavedIds));
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const runSearch = async (q: string) => {
    const trimmed = q.trim();
    setActiveSearch(trimmed);
    if (!trimmed) {
      setLessons(initialLessons);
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
          verified_only: verifiedOnly,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as LearnSearchResponse;
        setLessons(data.matches);
      }
    } finally {
      setSearching(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(searchQuery);
  };

  const clearSearch = () => {
    setSearchQuery("");
    setActiveSearch("");
    setLessons(initialLessons);
  };

  const filteredLessons = useMemo(() => {
    return lessons.filter((lesson) => {
      if (verifiedOnly && !lesson.author?.is_verified) return false;
      return true;
    });
  }, [lessons, verifiedOnly]);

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
      setToast(!isSignedIn ? "Sign in with GitHub to save likes." : "Liked.");
      return;
    }

    const res = await fetch("/api/likes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lesson_id: lessonId }),
    });
    if (!res.ok) {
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
      setToast(!isSignedIn ? "Sign in with GitHub to bookmark lessons." : "Saved.");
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
      {/* Clean Minimal Search & Verified Filter Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <form onSubmit={handleSearchSubmit} className="flex flex-1 gap-2">
          <div className="relative flex flex-1 items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#717882]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search lessons..."
              className="h-9 w-full rounded-[4px] border border-[#232830] bg-[#14171c] pl-9 pr-9 font-sans text-sm text-[#fafafa] placeholder:text-[#717882] focus:border-[#3e4654] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={clearSearch}
                className="absolute right-2.5 rounded p-1 text-[#717882] hover:text-[#fafafa]"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-[4px] bg-[#fafafa] px-4 font-sans text-xs font-medium text-[#0c0e11] transition-colors hover:bg-[#e2e2e6] disabled:opacity-45"
          >
            {searching ? "Searching..." : "Search"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => setVerifiedOnly((v) => !v)}
          className={`inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[4px] border px-3 font-sans text-xs font-medium transition-colors ${
            verifiedOnly
              ? "border-[#34d399]/55 bg-[#142922] text-[#a7f3d0]"
              : "border-[#232830] bg-[#14171c] text-[#8f96a3] hover:border-[#363d48] hover:text-[#fafafa]"
          }`}
        >
          <BadgeCheck className="h-3.5 w-3.5" />
          Verified
        </button>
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
        <div className="rounded-md border border-[#232830] bg-[#14171c] p-6 text-center">
          <p className="text-sm font-medium text-[#fafafa]">
            No lessons match your search yet.
          </p>
          <p className="mt-1 text-xs text-[#8f96a3]">
            Build a new lesson with your assistant on &ldquo;{activeSearch || "this topic"}&rdquo;.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <CopyButton
              text={buildCustomTopicPrompt(activeSearch || "my topic")}
              label="Copy Agent Prompt"
              variant="primary"
              size="md"
            />
            {activeSearch && (
              <button
                type="button"
                onClick={clearSearch}
                className="h-9 rounded-[4px] border border-[#2a303a] bg-[#0e1014] px-3 font-sans text-xs text-[#8f96a3] hover:text-[#fafafa]"
              >
                Reset Search
              </button>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-[4px] border border-[#2a303a] bg-[#14171c] px-3.5 py-2 font-sans text-xs text-[#fafafa] shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
