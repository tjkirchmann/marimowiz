import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSupabasePublicConfig } from "@/lib/supabase/env";
import { buildCustomTopicPrompt } from "@/lib/agent-prompt";
import { normalizeLessonRow } from "@/lib/lessons-data";
import { searchShowcaseLessons } from "@/data/showcase-lessons";
import type { LearnSearchResponse, LessonRecord } from "@/types/marimowiz";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    query?: string;
    match_count?: number;
    mode?: string | null;
    verified_only?: boolean;
  };

  const query = (body.query || "").trim();
  const matchCount = Math.min(24, Math.max(1, Number(body.match_count ?? 9)));
  const mode = body.mode && body.mode !== "all" ? body.mode : null;
  const verifiedOnly = Boolean(body.verified_only);
  const agentPrompt = buildCustomTopicPrompt(query);

  if (!query) {
    return NextResponse.json<LearnSearchResponse>({
      matches: searchShowcaseLessons({ mode, verifiedOnly }).slice(0, matchCount),
      agent_prompt: agentPrompt,
      source: "fallback",
    });
  }

  const pubCfg = getSupabasePublicConfig();
  const supabase = await createSupabaseServerClient();
  let userId: string | null = null;
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userId = user?.id ?? null;
  }

  // 1. Primary path: Supabase Edge Function `learn-search` (gte-small + pgvector)
  if (pubCfg) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const fnHeaders: Record<string, string> = {
        "Content-Type": "application/json",
        apikey: pubCfg.anonKey,
      };
      if (!pubCfg.anonKey.startsWith("sb_")) {
        fnHeaders.Authorization = `Bearer ${pubCfg.anonKey}`;
      }
      const res = await fetch(`${pubCfg.url}/functions/v1/learn-search`, {
        method: "POST",
        headers: fnHeaders,
        body: JSON.stringify({
          query,
          match_count: matchCount,
          mode,
          verified_only: verifiedOnly,
          user_id: userId,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.ok) {
        const data = (await res.json()) as {
          matches?: Record<string, unknown>[];
          agent_prompt?: string;
        };
        if (Array.isArray(data.matches)) {
          const matches: LessonRecord[] = data.matches.map((m) => normalizeLessonRow(m));
          return NextResponse.json<LearnSearchResponse>({
            matches,
            agent_prompt: data.agent_prompt || agentPrompt,
            source: "pgvector",
          });
        }
      }
    } catch {
      // Fall through to Postgres text/tag fallback
    }
  }

  // 2. Graceful Postgres ILIKE + tag fallback when Edge Function isn't deployed yet
  if (supabase) {
    try {
      const escaped = query.replace(/[%_,]/g, "");
      let qBuilder = supabase
        .from("lessons")
        .select(
          "id, author_id, slug, title, description, mode, tags, notebook_url, wasm_url, audio_url, deck_json, socratic_questions, primary_sources, likes_count, saves_count, created_at, profiles:author_id(id, username, avatar_url, is_verified)"
        )
        .limit(matchCount * 2);

      if (mode) {
        qBuilder = qBuilder.eq("mode", mode);
      }
      if (escaped) {
        qBuilder = qBuilder.or(
          `title.ilike.%${escaped}%,description.ilike.%${escaped}%,slug.ilike.%${escaped}%`
        );
      }

      const { data, error } = await qBuilder;
      if (!error && data && data.length > 0) {
        let matches = data.map((row) => ({
          ...normalizeLessonRow(row as unknown as Record<string, unknown>),
          similarity: 0.78,
        }));
        if (verifiedOnly) {
          matches = matches.filter((m) => m.author?.is_verified);
        }
        return NextResponse.json<LearnSearchResponse>({
          matches: matches.slice(0, matchCount),
          agent_prompt: agentPrompt,
          source: "fallback",
        });
      }
    } catch {
      // Fall through to seeded showcase fallback
    }
  }

  // 3. Built-in showcase fallback when DB isn't seeded or configured yet
  const showcaseMatches = searchShowcaseLessons({ query, mode, verifiedOnly }).slice(0, matchCount);
  return NextResponse.json<LearnSearchResponse>({
    matches: showcaseMatches,
    agent_prompt: agentPrompt,
    source: "fallback",
  });
}
