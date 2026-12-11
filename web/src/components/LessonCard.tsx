"use client";

import Link from "next/link";
import { Bookmark, Heart, Share2, Trash2 } from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { LessonThumbnail } from "@/components/LessonThumbnail";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { buildPullLessonPrompt, buildShareToXUrl } from "@/lib/agent-prompt";
import type { LessonRecord } from "@/types/marimowiz";

interface LessonCardProps {
  lesson: LessonRecord;
  isLiked?: boolean;
  isSaved?: boolean;
  onToggleLike?: (lessonId: string) => void;
  onToggleSave?: (lessonId: string) => void;
  onDelete?: (slug: string) => void;
  showSimilarity?: boolean;
}

export function LessonCard({
  lesson,
  isLiked = false,
  isSaved = false,
  onToggleLike,
  onToggleSave,
  onDelete,
  showSimilarity = false,
}: LessonCardProps) {
  const prompt = buildPullLessonPrompt(lesson.slug);
  const shareUrl = buildShareToXUrl({ title: lesson.title, slug: lesson.slug });

  // Single-row max tag budget: show up to 2 concise tags + "+N" overflow pill
  const visibleTags = lesson.tags.slice(0, 2);
  const overflowCount = Math.max(0, lesson.tags.length - visibleTags.length);

  return (
    <article className="group flex h-full flex-col justify-between rounded-md border border-[#232830] bg-[#14171c] p-3.5 transition-colors hover:border-[#363d48]">
      <div>
        {/* Visual Thumbnail of the Interactive Lesson */}
        <div className="relative mb-3">
          <Link href={`/lesson/${lesson.slug}`} className="block">
            <LessonThumbnail slug={lesson.slug} title={lesson.title} />
          </Link>

          {showSimilarity && typeof lesson.similarity === "number" && (
            <span className="absolute left-2 top-2 rounded bg-[#0c0e11]/90 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#34d399] border border-[#232830]">
              {Math.round(lesson.similarity * 100)}%
            </span>
          )}

          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(lesson.slug)}
              title="Delete lesson"
              className="absolute right-2 top-2 rounded bg-[#0c0e11]/90 p-1.5 text-[#8f96a3] border border-[#232830] transition-colors hover:border-rose-400/50 hover:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Title & 2-line Description (Clean Sans-Serif) */}
        <Link href={`/lesson/${lesson.slug}`} className="block">
          <h3 className="line-clamp-2 font-sans text-[15px] font-medium leading-snug text-[#fafafa] transition-colors group-hover:text-[#34d399]">
            {lesson.title}
          </h3>
          <p className="mt-1.5 line-clamp-2 font-sans text-xs leading-relaxed text-[#8f96a3]">
            {lesson.description}
          </p>
        </Link>

        {/* Single-row Tags max + "+N" overflow */}
        {visibleTags.length > 0 && (
          <div className="mt-3 flex flex-nowrap items-center gap-1.5 overflow-hidden">
            {visibleTags.map((tag) => (
              <span
                key={tag}
                className="max-w-[110px] truncate rounded-[3px] border border-[#232830] bg-[#0e1014] px-2 py-0.5 font-sans text-[11px] text-[#8f96a3]"
              >
                {tag}
              </span>
            ))}
            {overflowCount > 0 && (
              <span className="shrink-0 rounded-[3px] border border-[#232830] bg-[#0e1014] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[#7d8590]">
                +{overflowCount}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Bottom: Primary Prompt CTA + Author (left) / Likes & Saves (right) */}
      <div className="mt-4 space-y-3 border-t border-[#232830] pt-3">
        <CopyButton text={prompt} label="Copy Agent Prompt" className="w-full" />

        <div className="flex items-center justify-between gap-2">
          {/* Author on bottom-left */}
          <div className="flex min-w-0 items-center gap-1.5">
            {lesson.author?.avatar_url ? (
              <img
                src={lesson.author.avatar_url}
                alt={lesson.author.username}
                className="h-5 w-5 shrink-0 rounded-full border border-[#232830] object-cover"
              />
            ) : (
              <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#232830] bg-[#0c0e11] text-[10px] font-medium text-[#8f96a3]">
                {(lesson.author?.username || "m")[0].toUpperCase()}
              </div>
            )}
            <span className="truncate font-sans text-xs text-[#8f96a3]">
              @{lesson.author?.username ?? "marimowiz"}
            </span>
            {lesson.author?.is_verified && <VerifiedBadge className="h-3.5 w-3.5 shrink-0" />}
          </div>

          {/* Likes, Saves, Share right-justified */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleLike?.(lesson.id)}
              className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-1 font-mono text-[11px] tabular-nums transition-colors ${
                isLiked
                  ? "border-rose-400/40 bg-rose-500/12 text-rose-300"
                  : "border-[#232830] bg-[#0e1014] text-[#8f96a3] hover:border-[#363d48] hover:text-[#fafafa]"
              }`}
              aria-label="Like lesson"
            >
              <Heart className={`h-3 w-3 ${isLiked ? "fill-current" : ""}`} />
              <span>{lesson.likes_count}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSave?.(lesson.id)}
              className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-1 font-mono text-[11px] tabular-nums transition-colors ${
                isSaved
                  ? "border-[#34d399]/50 bg-[#142922] text-[#a7f3d0]"
                  : "border-[#232830] bg-[#0e1014] text-[#8f96a3] hover:border-[#363d48] hover:text-[#fafafa]"
              }`}
              aria-label="Save lesson"
            >
              <Bookmark className={`h-3 w-3 ${isSaved ? "fill-current" : ""}`} />
              <span>{lesson.saves_count}</span>
            </button>

            <a
              href={shareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center rounded-[4px] border border-[#232830] bg-[#0e1014] p-1.5 text-[#8f96a3] transition-colors hover:border-[#363d48] hover:text-[#fafafa]"
              title="Share to X"
              aria-label="Share to X"
            >
              <Share2 className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}
