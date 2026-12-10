import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminClient } from "@/components/AdminClient";
import { createSupabaseServerClient, getCurrentUserProfile } from "@/lib/supabase/server";
import { normalizeLessonRow } from "@/lib/lessons-data";
import type { LessonRecord, ProfileSummary } from "@/types/marimowiz";

export const metadata: Metadata = {
  title: "Admin Console",
  description: "RLS-protected MarimoWiz admin moderation console.",
};

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const userCtx = await getCurrentUserProfile();

  // Strict server-side admin guard — redirects non-admins immediately to /
  if (!userCtx || !userCtx.profile.is_admin) {
    redirect("/");
  }

  const supabase = await createSupabaseServerClient();
  let users: ProfileSummary[] = [];
  let lessons: LessonRecord[] = [];

  if (supabase) {
    const [usersRes, lessonsRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, username, avatar_url, is_verified, is_admin, created_at")
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("lessons")
        .select(
          "id, author_id, slug, title, description, mode, tags, notebook_url, wasm_url, audio_url, deck_json, socratic_questions, primary_sources, likes_count, saves_count, created_at, profiles:author_id(id, username, avatar_url, is_verified)"
        )
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    users = (usersRes.data ?? []) as ProfileSummary[];
    lessons = (lessonsRes.data ?? []).map((r) =>
      normalizeLessonRow(r as unknown as Record<string, unknown>)
    );
  }

  return <AdminClient initialUsers={users} initialLessons={lessons} />;
}
