"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Download,
  ExternalLink,
  Heart,
  HelpCircle,
  Lightbulb,
  Share2,
  ShieldCheck,
  X,
} from "lucide-react";
import { LessonPlayerAdapter } from "@/components/LessonPlayerAdapter";
import { CopyButton } from "@/components/CopyButton";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { buildPullLessonPrompt, buildShareToXUrl } from "@/lib/agent-prompt";
import type { LessonRecord } from "@/types/marimowiz";

interface LessonDetailClientProps {
  lesson: LessonRecord;
  initialLiked: boolean;
  initialSaved: boolean;
  isSignedIn: boolean;
}

export function LessonDetailClient({
  lesson,
  initialLiked,
  initialSaved,
  isSignedIn,
}: LessonDetailClientProps) {
  const [liked, setLiked] = useState(initialLiked);
  const [saved, setSaved] = useState(initialSaved);
  const [likesCount, setLikesCount] = useState(lesson.likes_count);
  const [savesCount, setSavesCount] = useState(lesson.saves_count);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | null>(null);

  const agentPrompt = buildPullLessonPrompt(lesson.slug);
  const shareUrl = buildShareToXUrl({ title: lesson.title, slug: lesson.slug });
  const questions = lesson.socratic_questions || [];
  const sources = lesson.primary_sources || [];

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const handleToggleLike = async () => {
    const next = !liked;
    setLiked(next);
    setLikesCount((c) => Math.max(0, c + (next ? 1 : -1)));

    if (!isSignedIn || lesson.id.startsWith("showcase-")) {
      showToast(!isSignedIn ? "Sign in with GitHub to persist likes." : "Showcase preview liked!");
      return;
    }

    const res = await fetch("/api/likes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lesson_id: lesson.id }),
    });
    if (!res.ok) {
      setLiked(!next);
      setLikesCount((c) => Math.max(0, c + (next ? -1 : 1)));
    }
  };

  const handleToggleSave = async () => {
    const next = !saved;
    setSaved(next);
    setSavesCount((c) => Math.max(0, c + (next ? 1 : -1)));

    if (!isSignedIn || lesson.id.startsWith("showcase-")) {
      showToast(!isSignedIn ? "Sign in with GitHub to save to Profile." : "Showcase bookmarked!");
      return;
    }

    const res = await fetch("/api/saves", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lesson_id: lesson.id }),
    });
    if (!res.ok) {
      setSaved(!next);
      setSavesCount((c) => Math.max(0, c + (next ? -1 : 1)));
    }
  };

  return (
    <div className="space-y-6">
      {/* Lesson Header */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/for-you"
            className="inline-flex items-center gap-1.5 font-mono text-xs text-[#869eb0] hover:text-[#34d399]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to For You
          </Link>

          <div className="flex items-center gap-2">
            <span className="rounded border border-[#6366f1]/40 bg-[#6366f1]/15 px-2 py-0.5 font-mono text-[10px] uppercase text-[#a5b4fc]">
              {lesson.mode}
            </span>
            <div className="flex items-center gap-1.5 font-mono text-xs text-[#869eb0]">
              {lesson.author?.avatar_url && (
                <img
                  src={lesson.author.avatar_url}
                  alt={lesson.author.username}
                  className="h-5 w-5 rounded-full border border-[#1e2d3b] object-cover"
                />
              )}
              <span>@{lesson.author?.username ?? "marimowiz"}</span>
              {lesson.author?.is_verified && <VerifiedBadge className="h-3.5 w-3.5" />}
            </div>
          </div>
        </div>

        <h1 className="text-xl font-bold tracking-tight text-[#edf4f7] sm:text-2xl">
          {lesson.title}
        </h1>
        <p className="text-sm leading-relaxed text-[#869eb0]">{lesson.description}</p>
      </div>

      {/* Shared LessonPlayer (Drop-in contract identical to @marimowiz/player) */}
      <LessonPlayerAdapter
        wasmBaseUrl={lesson.wasm_url}
        fallbackNotebookCode={lesson.fallback_notebook_code}
        audioUrl={lesson.audio_url}
        deck={lesson.deck_json}
        topBarLeft={
          <span className="truncate font-mono text-xs text-[#edf4f7]">
            {lesson.slug}.py
          </span>
        }
      />

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#1e2d3b] bg-[#111a23] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <CopyButton text={agentPrompt} label="Copy Agent Prompt" size="md" />

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#fbbf24]/45 bg-[#fbbf24]/12 px-3 py-2 font-mono text-xs font-medium text-[#fde68a] hover:bg-[#fbbf24]/22"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            Warm-up Questions ({questions.length})
          </button>

          <a
            href={lesson.notebook_url || `/api/lessons/${encodeURIComponent(lesson.slug)}?format=py`}
            download={`${lesson.slug}.py`}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#1e2d3b] bg-[#0b1117] px-3 py-2 font-mono text-xs text-[#edf4f7] hover:border-[#34d399]/60"
          >
            <Download className="h-3.5 w-3.5 text-[#34d399]" />
            Download .py
          </a>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleLike}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 font-mono text-xs transition-colors ${
              liked
                ? "border-rose-400/50 bg-rose-500/15 text-rose-300"
                : "border-[#1e2d3b] bg-[#0b1117] text-[#869eb0] hover:text-[#edf4f7]"
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${liked ? "fill-current" : ""}`} />
            <span>{likesCount}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleSave}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 font-mono text-xs transition-colors ${
              saved
                ? "border-[#fbbf24]/50 bg-[#fbbf24]/15 text-[#fde68a]"
                : "border-[#1e2d3b] bg-[#0b1117] text-[#869eb0] hover:text-[#edf4f7]"
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${saved ? "fill-current" : ""}`} />
            <span>{savesCount}</span>
          </button>

          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#1e2d3b] bg-[#0b1117] px-3 py-2 font-mono text-xs text-[#869eb0] hover:border-[#34d399]/60 hover:text-[#edf4f7]"
          >
            <Share2 className="h-3.5 w-3.5" />
            Share to X
          </a>
        </div>
      </div>

      {/* Primary Sources Citation Cards */}
      <section className="space-y-3 rounded-xl border border-[#1e2d3b] bg-[#111a23]/80 p-5">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[#34d399]" />
          <h2 className="font-mono text-sm font-semibold text-[#edf4f7]">
            Primary Sources ({sources.length})
          </h2>
        </div>

        {sources.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {sources.map((src, idx) => (
              <a
                key={`${src.url}-${idx}`}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col justify-between rounded-lg border border-[#1e2d3b] bg-[#0b1117] p-3.5 transition-colors hover:border-[#34d399]/55"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[#edf4f7] group-hover:text-[#34d399] sm:text-sm">
                      {src.title}
                    </h3>
                    <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#869eb0] group-hover:text-[#34d399]" />
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-[#34d399]/80">
                    {src.author_or_org}
                  </p>
                  {src.note && (
                    <p className="mt-1.5 text-xs leading-relaxed text-[#869eb0]">{src.note}</p>
                  )}
                </div>
              </a>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#869eb0]">
            No external primary sources attached to this lesson yet.
          </p>
        )}
      </section>

      {/* Interactive Client-Only Socratic Warm-up Drawer / Mobile Bottom Sheet */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-end bg-black/65 backdrop-blur-xs sm:items-stretch"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full flex-col rounded-t-2xl border-t border-[#1e2d3b] bg-[#0b1117] sm:max-h-full sm:w-[440px] sm:rounded-none sm:border-l sm:border-t-0"
          >
            <div className="flex items-center justify-between border-b border-[#1e2d3b] bg-[#111a23] px-4 py-3">
              <div>
                <h2 className="font-mono text-sm font-semibold text-[#edf4f7]">
                  Socratic Warm-up ({questions.length})
                </h2>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#34d399]">
                  <ShieldCheck className="h-3 w-3" />
                  Client-only practice — your answers never leave this browser
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-md p-1.5 text-[#869eb0] hover:bg-[#1e2d3b] hover:text-[#edf4f7]"
                aria-label="Close warm-up drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {questions.length === 0 ? (
                <p className="text-xs text-[#869eb0]">
                  No warm-up questions were included with this lesson.
                </p>
              ) : (
                questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[#1e2d3b] bg-[#111a23] p-4"
                  >
                    <div className="flex items-center justify-between font-mono text-[10px] text-[#869eb0]">
                      <span>
                        Q{idx + 1} · {q.kind.replace("_", " ")}
                      </span>
                      {q.round && <span>Round {q.round}</span>}
                    </div>
                    <p className="mt-2 text-sm font-medium leading-snug text-[#edf4f7]">
                      {q.prompt}
                    </p>

                    {/* Choice */}
                    {q.kind === "choice" && q.options && (
                      <div className="mt-3 space-y-1.5">
                        {q.options.map((opt) => {
                          const selected = answers[q.id] === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                              }
                              className={`w-full rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                                selected
                                  ? "border-[#34d399] bg-[#34d399]/15 text-[#edf4f7]"
                                  : "border-[#1e2d3b] bg-[#0b1117] text-[#869eb0] hover:border-[#2dd4bf]/50 hover:text-[#edf4f7]"
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Scale */}
                    {q.kind === "scale" && (
                      <div className="mt-3 space-y-2">
                        <input
                          type="range"
                          min={1}
                          max={5}
                          value={Number(answers[q.id] || 3)}
                          onChange={(e) =>
                            setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          className="w-full accent-[#34d399]"
                        />
                        <div className="flex justify-between font-mono text-[10px] text-[#869eb0]">
                          <span>{q.scale_labels?.[0] ?? "Low"}</span>
                          <span className="text-[#34d399]">
                            {answers[q.id] || "3"} / 5
                          </span>
                          <span>{q.scale_labels?.[1] ?? "High"}</span>
                        </div>
                      </div>
                    )}

                    {/* Short text / code_predict */}
                    {(q.kind === "short_text" || q.kind === "code_predict") && (
                      <textarea
                        rows={2}
                        value={answers[q.id] || ""}
                        onChange={(e) =>
                          setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Jot down your intuition before watching..."
                        className="mt-3 w-full rounded-lg border border-[#1e2d3b] bg-[#0b1117] p-2.5 text-xs text-[#edf4f7] placeholder:text-[#869eb0]/60 focus:border-[#34d399]/60 focus:outline-none"
                      />
                    )}

                    {q.hint && (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedHints((prev) => ({
                              ...prev,
                              [q.id]: !prev[q.id],
                            }))
                          }
                          className="inline-flex items-center gap-1 font-mono text-[11px] text-[#fbbf24] hover:underline"
                        >
                          <Lightbulb className="h-3 w-3" />
                          {revealedHints[q.id] ? "Hide hint" : "Show hint"}
                        </button>
                        {revealedHints[q.id] && (
                          <p className="mt-1.5 rounded-md border border-[#fbbf24]/30 bg-[#fbbf24]/10 p-2 text-xs text-[#fde68a]">
                            {q.hint}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-[#1e2d3b] bg-[#111a23] p-3">
              <CopyButton
                text={agentPrompt}
                label="Run Full Adaptive Socratic Loop in Agent"
                className="w-full"
                size="md"
              />
            </div>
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
