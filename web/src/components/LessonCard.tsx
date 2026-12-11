"use client";

import Link from "next/link";
import { Bookmark, ExternalLink, Heart, Share2, Trash2 } from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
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

const MODE_LABELS: Record<LessonRecord["mode"], { label: string; color: string }> = {
  slides: {
    label: "Slides",
    color: "border-[#6366f1]/45 bg-[#6366f1]/15 text-[#a5b4fc]",
  },
  app: {
    label: "App",
    color: "border-[#34d399]/45 bg-[#34d399]/15 text-[#6ee7b7]",
  },
  notebook: {
    label: "Notebook",
    color: "border-[#fbbf24]/45 bg-[#fbbf24]/15 text-[#fde68a]",
  },
};

const FORMULA_PREVIEWS: Record<string, string> = {
  "meet-marimowiz": "2 quick questions  ->  playable slides  ->  free replay",
  "postgres-rls-mvcc": "xmin <= txid < xmax  &&  auth.uid() = author_id",
  "attention-sqrt-dk": "softmax(Q · Kᵀ / √d_k) · V",
  "gimbal-lock-quaternions": "q(θ) = cos(θ/2) + û · sin(θ/2)",
  "pid-controllers": "u(t) = Kp·e + Ki∫e dt + Kd·de/dt",
};

export function LessonCard({
  lesson,
  isLiked = false,
  isSaved = false,
  onToggleLike,
  onToggleSave,
  onDelete,
  showSimilarity = false,
}: LessonCardProps) {
  const modeStyle = MODE_LABELS[lesson.mode] ?? MODE_LABELS.slides;
  const prompt = buildPullLessonPrompt(lesson.slug);
  const shareUrl = buildShareToXUrl({ title: lesson.title, slug: lesson.slug });
  const formulaPreview =
    FORMULA_PREVIEWS[lesson.slug] ??
    `marimo run ${lesson.slug}.py --mode ${lesson.mode}`;

  return (
    <article className="group flex flex-col justify-between rounded-xl border border-[#1e2d3b] bg-[#111a23] p-4 transition-colors hover:border-[#2dd4bf]/45">
      <div>
        {/* Top Row: Mode badge + optional similarity badge + delete */}
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider ${modeStyle.color}`}
            >
              {modeStyle.label}
            </span>
            {showSimilarity && typeof lesson.similarity === "number" && (
              <span className="inline-flex items-center rounded border border-[#fbbf24]/40 bg-[#fbbf24]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#fde68a]">
                {Math.round(lesson.similarity * 100)}% match
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(lesson.slug)}
                title="Delete lesson"
                className="rounded p-1 text-[#869eb0] transition-colors hover:bg-red-500/15 hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            <Link
              href={`/lesson/${lesson.slug}`}
              className="inline-flex items-center gap-1 text-[11px] font-mono text-[#869eb0] transition-colors hover:text-[#34d399]"
              title="Open interactive lesson"
            >
              Open
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>

        {/* Monospace formula / concept preview strip */}
        <pre className="mb-2.5 overflow-x-auto rounded-md border border-[#1e2d3b] bg-[#050a0f] px-2.5 py-1.5 font-mono text-[11px] text-[#34d399]">
          {formulaPreview}
        </pre>

        {/* Title & 2-line description */}
        <Link href={`/lesson/${lesson.slug}`} className="block">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-[#edf4f7] transition-colors group-hover:text-[#34d399] sm:text-[15px]">
            {lesson.title}
          </h3>
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#869eb0]">
            {lesson.description}
          </p>
        </Link>

        {/* Tags */}
        {lesson.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1">
            {lesson.tags.slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="rounded border border-[#1e2d3b] bg-[#0b1117] px-1.5 py-0.5 font-mono text-[10px] text-[#869eb0]"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Bottom: Author + Primary Copy Agent Prompt CTA + Social Row */}
      <div className="mt-4 space-y-3 border-t border-[#1e2d3b]/80 pt-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {lesson.author?.avatar_url ? (
              <img
                src={lesson.author.avatar_url}
                alt={lesson.author.username}
                className="h-5 w-5 shrink-0 rounded-full border border-[#1e2d3b] object-cover"
              />
            ) : (
              <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#1e2d3b] bg-[#0b1117] font-mono text-[10px] text-[#869eb0]">
                {(lesson.author?.username || "m")[0].toUpperCase()}
              </div>
            )}
            <span className="truncate font-mono text-[11px] text-[#869eb0]">
              @{lesson.author?.username ?? "marimowiz"}
            </span>
            {lesson.author?.is_verified && <VerifiedBadge className="h-3.5 w-3.5 shrink-0" />}
          </div>
          <span className="shrink-0 font-mono text-[10px] text-[#869eb0]/80">
            {lesson.socratic_questions.length} Qs
          </span>
        </div>

        {/* Prominent 1-click Copy Agent Prompt */}
        <CopyButton text={prompt} label="Copy Agent Prompt" className="w-full" />

        {/* Secondary Action Row: Like, Save, Share to X */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleLike?.(lesson.id)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] transition-colors ${
                isLiked
                  ? "border-rose-400/50 bg-rose-500/15 text-rose-300"
                  : "border-[#1e2d3b] bg-[#0b1117] text-[#869eb0] hover:border-[#2dd4bf]/40 hover:text-[#edf4f7]"
              }`}
              aria-label="Like lesson"
            >
              <Heart className={`h-3 w-3 ${isLiked ? "fill-current" : ""}`} />
              <span>{lesson.likes_count}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleSave?.(lesson.id)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] transition-colors ${
                isSaved
                  ? "border-[#fbbf24]/50 bg-[#fbbf24]/15 text-[#fde68a]"
                  : "border-[#1e2d3b] bg-[#0b1117] text-[#869eb0] hover:border-[#2dd4bf]/40 hover:text-[#edf4f7]"
              }`}
              aria-label="Save lesson"
            >
              <Bookmark className={`h-3 w-3 ${isSaved ? "fill-current" : ""}`} />
              <span>{lesson.saves_count}</span>
            </button>
          </div>

          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-[#1e2d3b] bg-[#0b1117] px-2 py-1 font-mono text-[11px] text-[#869eb0] transition-colors hover:border-[#2dd4bf]/40 hover:text-[#edf4f7]"
            title="Share to X"
          >
            <Share2 className="h-3 w-3" />
            <span>Share</span>
          </a>
        </div>
      </div>
    </article>
  );
}
