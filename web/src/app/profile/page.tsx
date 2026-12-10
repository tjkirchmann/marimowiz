import type { Metadata } from "next";
import { ProfileClient } from "@/components/ProfileClient";
import { createSupabaseServerClient, getCurrentUserProfile } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { normalizeLessonRow } from "@/lib/lessons-data";
import type { LessonRecord } from "@/types/marimowiz";

export const metadata: Metadata = {
  title: "Profile",
  description: "Manage your published MarimoWiz lessons, likes, saves, and connected coding agents.",
};

export const dynamic = "force-dynamic";

const LESSON_SELECT =
  "id, author_id, slug, title, description, mode, tags, notebook_url, wasm_url, audio_url, deck_json, socratic_questions, primary_sources, likes_count, saves_count, created_at, profiles:author_id(id, username, avatar_url, is_verified)";

export default async function ProfilePage() {
  const supabaseEnabled = isSupabaseConfigured();
  const userCtx = await getCurrentUserProfile();

  if (!userCtx) {
    return (
      <ProfileClient
        profile={null}
        supabaseEnabled={supabaseEnabled}
        uploads={[]}
        likedLessons={[]}
        savedLessons={[]}
      />
    );
  }

  const supabase = await createSupabaseServerClient();
  let uploads: LessonRecord[] = [];
  let likedLessons: LessonRecord[] = [];
  let savedLessons: LessonRecord[] = [];

  if (supabase) {
    const [uploadsRes, likesRes, savesRes] = await Promise.all([
      supabase
        .from("lessons")
        .select(LESSON_SELECT)
        .eq("author_id", userCtx.userId)
        .order("created_at", { ascending: false }),
      supabase
        .from("likes")
        .select(`lesson:lesson_id(${LESSON_SELECT})`)
        .eq("user_id", userCtx.userId)
        .order("created_at", { ascending: false }),
      supabase
        .from("saves")
        .select(`lesson:lesson_id(${LESSON_SELECT})`)
        .eq("user_id", userCtx.userId)
        .order("created_at", { ascending: false }),
    ]);

    uploads = (uploadsRes.data ?? []).map((r) =>
      normalizeLessonRow(r as unknown as Record<string, unknown>)
    );
    likedLessons = (likesRes.data ?? [])
      .map((r) => (r as unknown as { lesson?: Record<string, unknown> }).lesson)
      .filter((l): l is Record<string, unknown> => Boolean(l))
      .map(normalizeLessonRow);
    savedLessons = (savesRes.data ?? [])
      .map((r) => (r as unknown as { lesson?: Record<string, unknown> }).lesson)
      .filter((l): l is Record<string, unknown> => Boolean(l))
      .map(normalizeLessonRow);
  }

  return (
    <ProfileClient
      profile={userCtx.profile}
      supabaseEnabled={supabaseEnabled}
      uploads={uploads}
      likedLessons={likedLessons}
      savedLessons={savedLessons}
    />
  );
}
