import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { normalizeLessonRow } from "@/lib/lessons-data";
import { searchShowcaseLessons } from "@/data/showcase-lessons";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();
  const mode = (searchParams.get("mode") || "").trim();
  const verifiedOnly = searchParams.get("verified") === "true" || searchParams.get("verified") === "1";
  const tab = searchParams.get("tab") === "explore" ? "explore" : "for_you";

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({
      lessons: searchShowcaseLessons({ query: q, mode: mode || null, verifiedOnly }),
      source: "showcase",
    });
  }

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    let rows: Record<string, unknown>[] = [];

    if (tab === "for_you" && !q) {
      const rpcRes = await supabase.rpc("get_for_you_lessons", {
        p_user_id: user?.id ?? null,
        p_limit: 40,
      });
      if (!rpcRes.error && Array.isArray(rpcRes.data)) {
        rows = rpcRes.data as Record<string, unknown>[];
      }
    }

    if (rows.length === 0) {
      let queryBuilder = supabase
        .from("lessons")
        .select(
          "id, author_id, slug, title, description, mode, tags, notebook_url, wasm_url, audio_url, deck_json, socratic_questions, primary_sources, likes_count, saves_count, created_at, profiles:author_id(id, username, avatar_url, is_verified)"
        )
        .order("likes_count", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(40);

      if (mode && mode !== "all") {
        queryBuilder = queryBuilder.eq("mode", mode);
      }
      if (q) {
        const escaped = q.replace(/[%_,]/g, "");
        if (escaped) {
          queryBuilder = queryBuilder.or(
            `title.ilike.%${escaped}%,description.ilike.%${escaped}%,slug.ilike.%${escaped}%`
          );
        }
      }

      const { data, error } = await queryBuilder;
      if (!error && data) {
        rows = data as unknown as Record<string, unknown>[];
      }
    }

    let lessons = rows.map(normalizeLessonRow);
    if (mode && mode !== "all") {
      lessons = lessons.filter((l) => l.mode === mode);
    }
    if (verifiedOnly) {
      lessons = lessons.filter((l) => l.author?.is_verified);
    }
    if (q) {
      const lower = q.toLowerCase();
      lessons = lessons.filter(
        (l) =>
          l.title.toLowerCase().includes(lower) ||
          l.description.toLowerCase().includes(lower) ||
          l.slug.toLowerCase().includes(lower) ||
          l.tags.some((t) => t.toLowerCase().includes(lower))
      );
    }

    if (lessons.length === 0 && !q) {
      return NextResponse.json({
        lessons: searchShowcaseLessons({ query: q, mode: mode || null, verifiedOnly }),
        source: "showcase",
      });
    }

    return NextResponse.json({ lessons, source: "supabase" });
  } catch {
    return NextResponse.json({
      lessons: searchShowcaseLessons({ query: q, mode: mode || null, verifiedOnly }),
      source: "showcase",
    });
  }
}
