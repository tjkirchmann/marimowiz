import type { LessonRecord, ProfileSummary } from "@/types/marimowiz";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SHOWCASE_LESSONS, getShowcaseLessonBySlug } from "@/data/showcase-lessons";

type RawLessonRow = Record<string, unknown>;

export function normalizeLessonRow(row: RawLessonRow): LessonRecord {
  const profilesRel = (row.profiles ?? row.author) as Record<string, unknown> | null | undefined;
  const author: ProfileSummary | undefined = profilesRel
    ? {
        id: String(profilesRel.id ?? row.author_id ?? ""),
        username: String(profilesRel.username ?? "anonymous"),
        avatar_url: (profilesRel.avatar_url as string | null) ?? null,
        is_verified: Boolean(profilesRel.is_verified),
      }
    : typeof row.author_username === "string" || typeof row.username === "string"
      ? {
          id: String(row.author_id ?? ""),
          username: String(row.author_username ?? row.username ?? "anonymous"),
          avatar_url: ((row.author_avatar_url ?? row.avatar_url) as string | null) ?? null,
          is_verified: Boolean(row.author_is_verified ?? row.is_verified),
        }
      : undefined;

  const deckJson = (row.deck_json ?? {}) as Partial<LessonRecord["deck_json"]>;
  const mode = (row.mode as LessonRecord["mode"]) || deckJson.mode || "slides";
  const socraticQuestions = Array.isArray(row.socratic_questions)
    ? (row.socratic_questions as LessonRecord["socratic_questions"])
    : Array.isArray(deckJson.socratic_questions)
      ? deckJson.socratic_questions
      : [];
  const primarySources = Array.isArray(row.primary_sources)
    ? (row.primary_sources as LessonRecord["primary_sources"])
    : Array.isArray(deckJson.primary_sources)
      ? deckJson.primary_sources
      : [];

  return {
    id: String(row.id ?? ""),
    author_id: String(row.author_id ?? ""),
    slug: String(row.slug ?? ""),
    title: String(row.title ?? "Untitled Lesson"),
    description: String(row.description ?? ""),
    mode,
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    notebook_url: String(row.notebook_url ?? ""),
    wasm_url: (row.wasm_url as string | null) ?? null,
    audio_url: (row.audio_url as string | null) ?? null,
    deck_json: {
      version: deckJson.version ?? 1,
      title: deckJson.title ?? String(row.title ?? ""),
      mode,
      duration_ms: typeof deckJson.duration_ms === "number" ? deckJson.duration_ms : 45000,
      cues: Array.isArray(deckJson.cues) ? deckJson.cues : [],
      captions: Array.isArray(deckJson.captions) ? deckJson.captions : [],
      socratic_questions: socraticQuestions,
      primary_sources: primarySources,
    },
    socratic_questions: socraticQuestions,
    primary_sources: primarySources,
    likes_count: Number(row.likes_count ?? 0),
    saves_count: Number(row.saves_count ?? 0),
    created_at: String(row.created_at ?? new Date().toISOString()),
    author,
    ...(typeof row.similarity === "number" ? { similarity: row.similarity } : {}),
  };
}

export async function fetchForYouLessons(userId?: string | null): Promise<{
  lessons: LessonRecord[];
  source: "supabase" | "showcase";
}> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { lessons: SHOWCASE_LESSONS, source: "showcase" };
  }

  try {
    const rpcRes = await supabase.rpc("get_for_you_lessons", {
      p_user_id: userId ?? null,
      p_limit: 30,
    });
    if (!rpcRes.error && Array.isArray(rpcRes.data) && rpcRes.data.length > 0) {
      return {
        lessons: rpcRes.data.map((r) => normalizeLessonRow(r as RawLessonRow)),
        source: "supabase",
      };
    }

    const { data, error } = await supabase
      .from("lessons")
      .select(
        "id, author_id, slug, title, description, mode, tags, notebook_url, wasm_url, audio_url, deck_json, socratic_questions, primary_sources, likes_count, saves_count, created_at, profiles:author_id(id, username, avatar_url, is_verified)"
      )
      .order("likes_count", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(30);

    if (!error && data && data.length > 0) {
      return {
        lessons: data.map((r) => normalizeLessonRow(r as unknown as RawLessonRow)),
        source: "supabase",
      };
    }
  } catch {
    // Graceful fallback to showcase lessons
  }

  return { lessons: SHOWCASE_LESSONS, source: "showcase" };
}

export async function fetchLessonBySlug(slug: string): Promise<LessonRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("lessons")
        .select(
          "id, author_id, slug, title, description, mode, tags, notebook_url, wasm_url, audio_url, deck_json, socratic_questions, primary_sources, likes_count, saves_count, created_at, profiles:author_id(id, username, avatar_url, is_verified)"
        )
        .eq("slug", slug)
        .maybeSingle();

      if (!error && data) {
        return normalizeLessonRow(data as unknown as RawLessonRow);
      }
    } catch {
      // Fallback below
    }
  }

  return getShowcaseLessonBySlug(slug) ?? null;
}

export async function fetchUserInteractions(userId: string): Promise<{
  likedIds: string[];
  savedIds: string[];
}> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { likedIds: [], savedIds: [] };

  try {
    const [likesRes, savesRes] = await Promise.all([
      supabase.from("likes").select("lesson_id").eq("user_id", userId),
      supabase.from("saves").select("lesson_id").eq("user_id", userId),
    ]);
    return {
      likedIds: (likesRes.data ?? []).map((r) => String(r.lesson_id)),
      savedIds: (savesRes.data ?? []).map((r) => String(r.lesson_id)),
    };
  } catch {
    return { likedIds: [], savedIds: [] };
  }
}
