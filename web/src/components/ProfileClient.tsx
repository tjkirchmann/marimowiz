"use client";

import { useState } from "react";
import Link from "next/link";
import { Bookmark, Github, Heart, Shield, Terminal, Upload, User } from "lucide-react";
import { FrogWizardIcon } from "@/components/FrogWizardIcon";
import { LessonCard } from "@/components/LessonCard";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { LessonRecord, ProfileSummary } from "@/types/marimowiz";

interface ProfileClientProps {
  profile: ProfileSummary | null;
  supabaseEnabled: boolean;
  uploads: LessonRecord[];
  likedLessons: LessonRecord[];
  savedLessons: LessonRecord[];
}

type ProfileTab = "uploads" | "liked" | "saved";

export function ProfileClient({
  profile,
  supabaseEnabled,
  uploads: initialUploads,
  likedLessons,
  savedLessons,
}: ProfileClientProps) {
  const [tab, setTab] = useState<ProfileTab>("uploads");
  const [uploads, setUploads] = useState<LessonRecord[]>(initialUploads);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGitHubSignIn = async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setNotice("Configure NEXT_PUBLIC_SUPABASE_URL & ANON_KEY in web/.env.local to sign in with GitHub.");
      return;
    }
    const redirectTo = `${window.location.origin}/auth/callback?next=/profile`;
    await supabase.auth.signInWithOAuth({
      provider: "github",
      options: { redirectTo },
    });
  };

  const handleDeleteUpload = async (slug: string) => {
    const confirmed = window.confirm(`Delete lesson "${slug}" permanently?`);
    if (!confirmed) return;

    const res = await fetch(`/api/lessons/${encodeURIComponent(slug)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setUploads((prev) => prev.filter((l) => l.slug !== slug));
      setNotice(`Deleted "${slug}".`);
    } else {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setNotice(err.error || "Failed to delete lesson.");
    }
  };

  if (!profile) {
    return (
      <div className="mx-auto my-8 max-w-md rounded-2xl border border-[#1e2d3b] bg-[#111a23] p-6 text-center">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-xl border border-[#1e2d3b] bg-[#0b1117]">
          <FrogWizardIcon size={54} />
        </div>
        <h1 className="text-lg font-semibold text-[#edf4f7]">Your MarimoWiz Profile</h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[#869eb0]">
          Sign in with GitHub to manage your published Marimo lessons, liked &amp; saved decks, and connect your local coding agent via device login.
        </p>

        <button
          type="button"
          onClick={handleGitHubSignIn}
          className="mt-5 inline-flex h-9 w-full items-center justify-center gap-2 rounded-[4px] bg-[#fafafa] px-4 font-sans text-xs font-medium text-[#0c0e11] transition-colors hover:bg-[#e2e2e6]"
        >
          <Github className="h-4 w-4" />
          Sign in with GitHub
        </button>

        {!supabaseEnabled && (
          <p className="mt-3 text-xs text-[#8f96a3]">
            Running in local preview mode. Add Supabase keys to enable GitHub sign-in.
          </p>
        )}
        {notice && <p className="mt-3 text-xs text-[#d0d7de]">{notice}</p>}
      </div>
    );
  }

  const likesReceived = uploads.reduce((sum, l) => sum + (l.likes_count || 0), 0);
  const activeList =
    tab === "uploads" ? uploads : tab === "liked" ? likedLessons : savedLessons;

  return (
    <div className="space-y-6">
      {/* Profile Header Card */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-[#1e2d3b] bg-[#111a23] p-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          {profile.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt={profile.username}
              className="h-16 w-16 rounded-full border-2 border-[#34d399]/50 object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#1e2d3b] bg-[#0b1117]">
              <User className="h-7 w-7 text-[#869eb0]" />
            </div>
          )}

          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="font-sans text-lg font-semibold text-[#fafafa]">
                @{profile.username}
              </h1>
              {profile.is_verified && <VerifiedBadge className="h-4 w-4" />}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-3 font-sans text-xs text-[#8f96a3]">
              <span>
                <strong className="font-mono text-[#fafafa]">{uploads.length}</strong> Uploads
              </span>
              <span>
                <strong className="font-mono text-[#fafafa]">{likesReceived}</strong> Likes Received
              </span>
              <span>
                <strong className="font-mono text-[#fafafa]">{savedLessons.length}</strong> Saved
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/device"
            className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[#fafafa] px-3 font-sans text-xs font-medium text-[#0c0e11] hover:bg-[#e2e2e6]"
          >
            <Terminal className="h-3.5 w-3.5" />
            Connect Assistant
          </Link>
          {profile.is_admin && (
            <Link
              href="/admin"
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[#2a303a] bg-[#0e1014] px-3 font-sans text-xs font-medium text-[#d0d7de] hover:border-[#3e4654] hover:text-[#fafafa]"
            >
              <Shield className="h-3.5 w-3.5 text-[#34d399]" />
              Admin
            </Link>
          )}
        </div>
      </section>

      {notice && (
        <div className="rounded-lg border border-[#34d399]/40 bg-[#111a23] px-3.5 py-2 font-mono text-xs text-[#34d399]">
          {notice}
        </div>
      )}

      {/* Sub-tabs: My Uploads | Liked | Saved */}
      <div className="flex items-center gap-1 border-b border-[#1e2d3b] pb-2">
        {(
          [
            { key: "uploads", label: "My Uploads", count: uploads.length, icon: Upload },
            { key: "liked", label: "Liked", count: likedLessons.length, icon: Heart },
            { key: "saved", label: "Saved", count: savedLessons.length, icon: Bookmark },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`relative inline-flex items-center gap-1.5 px-3 py-2 font-sans text-xs transition-colors ${
                active
                  ? "font-medium text-[#fafafa] border-b-2 border-[#fafafa]"
                  : "text-[#7d8590] hover:text-[#d0d7de]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
              <span className="rounded bg-[#0b1117] px-1.5 py-0.5 text-[10px] text-[#869eb0]">
                {item.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Lessons Grid */}
      {activeList.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {activeList.map((lesson) => (
            <LessonCard
              key={lesson.id}
              lesson={lesson}
              isLiked={tab === "liked"}
              isSaved={tab === "saved"}
              onDelete={tab === "uploads" ? handleDeleteUpload : undefined}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-[#1e2d3b] bg-[#111a23]/70 p-8 text-center">
          <p className="text-sm text-[#edf4f7]">
            {tab === "uploads"
              ? "No published lessons yet."
              : tab === "liked"
                ? "You haven't liked any lessons yet."
                : "No bookmarked lessons yet."}
          </p>
          <p className="mt-1 text-xs text-[#869eb0]">
            {tab === "uploads"
              ? "Build a lesson in Codex, Claude, or Antigravity and click Confirm & Publish."
              : "Explore the For You tab to discover interactive Marimo lessons."}
          </p>
          <Link
            href={tab === "uploads" ? "/device" : "/for-you"}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-[#34d399]/50 bg-[#34d399]/15 px-3.5 py-1.5 font-mono text-xs text-[#34d399] hover:bg-[#34d399]/25"
          >
            {tab === "uploads" ? "Connect Coding Agent" : "Browse For You"}
          </Link>
        </div>
      )}
    </div>
  );
}
