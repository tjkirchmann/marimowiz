import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface LearnSearchRequest {
  query?: string;
  match_count?: number;
  match_threshold?: number;
  mode?: string;
  verified_only?: boolean;
  user_id?: string | null;
}

interface MatchLessonRpcRow {
  id: string;
  author_id: string;
  slug: string;
  title: string;
  description: string;
  mode: "slides" | "app" | "notebook";
  tags: string[];
  notebook_url: string;
  wasm_url: string | null;
  audio_url: string | null;
  deck_json: Record<string, unknown>;
  socratic_questions: unknown[];
  primary_sources: unknown[];
  likes_count: number;
  saves_count: number;
  created_at: string;
  author_username: string;
  author_avatar_url: string | null;
  author_is_verified: boolean;
  similarity: number;
}

const VALID_MODES = new Set(["slides", "app", "notebook"]);
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const embeddingModel = new Supabase.ai.Session("gte-small");

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse(
        { error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY" },
        500,
      );
    }

    const body = (await req.json()) as LearnSearchRequest;
    const query = typeof body.query === "string" ? body.query.trim() : "";

    if (!query) {
      return jsonResponse({ error: "query must be a non-empty string" }, 400);
    }

    const requestedCount = Math.min(
      Math.max(Number(body.match_count) || 12, 1),
      50,
    );
    const matchThreshold =
      typeof body.match_threshold === "number" &&
      Number.isFinite(body.match_threshold)
        ? body.match_threshold
        : 0.25;
    const normalizedMode =
      typeof body.mode === "string" && VALID_MODES.has(body.mode.toLowerCase())
        ? body.mode.toLowerCase()
        : null;
    const verifiedOnly = Boolean(body.verified_only);
    const userId =
      typeof body.user_id === "string" && UUID_REGEX.test(body.user_id)
        ? body.user_id
        : null;

    // 1. Embed query with Supabase built-in gte-small (384 dims)
    const rawEmbedding = await embeddingModel.run(query.slice(0, 2000), {
      mean_pool: true,
      normalize: true,
    });
    const embedding = Array.from(rawEmbedding as ArrayLike<number>);
    const vectorLiteral = JSON.stringify(embedding);

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // 2. Call match_lessons RPC (over-fetch slightly when filtering by mode/verified)
    const rpcCount =
      normalizedMode || verifiedOnly
        ? Math.min(Math.max(requestedCount * 3, 24), 50)
        : requestedCount;

    const { data: rpcRows, error: rpcError } = await supabase.rpc(
      "match_lessons",
      {
        query_embedding: vectorLiteral,
        match_threshold: matchThreshold,
        match_count: rpcCount,
      },
    );

    if (rpcError) {
      return jsonResponse(
        { error: `match_lessons RPC failed: ${rpcError.message}` },
        500,
      );
    }

    const filteredRows = ((rpcRows ?? []) as MatchLessonRpcRow[])
      .filter((row) => {
        if (normalizedMode && row.mode !== normalizedMode) return false;
        if (verifiedOnly && !row.author_is_verified) return false;
        return true;
      })
      .slice(0, requestedCount);

    // Shape rows into LessonRecord contract (docs/CONTRACTS.md)
    const matches = filteredRows.map((row) => ({
      id: row.id,
      author_id: row.author_id,
      slug: row.slug,
      title: row.title,
      description: row.description,
      mode: row.mode,
      tags: row.tags ?? [],
      notebook_url: row.notebook_url,
      wasm_url: row.wasm_url,
      audio_url: row.audio_url,
      deck_json: row.deck_json ?? {},
      socratic_questions: row.socratic_questions ?? [],
      primary_sources: row.primary_sources ?? [],
      likes_count: row.likes_count ?? 0,
      saves_count: row.saves_count ?? 0,
      created_at: row.created_at,
      similarity: row.similarity,
      author: {
        id: row.author_id,
        username: row.author_username,
        avatar_url: row.author_avatar_url,
        is_verified: row.author_is_verified,
      },
    }));

    // 3. Log query into learning_queries (non-blocking on FK issues)
    const { error: logError } = await supabase.from("learning_queries").insert({
      user_id: userId,
      query_text: query,
      embedding: vectorLiteral,
    });
    if (logError) {
      // Retry without user_id if profile FK failed, otherwise just log warning
      if (userId) {
        await supabase.from("learning_queries").insert({
          user_id: null,
          query_text: query,
          embedding: vectorLiteral,
        });
      } else {
        console.warn("[learn-search] failed to log query:", logError.message);
      }
    }

    // 4. Construct ready-to-paste MarimoWiz agent prompt
    const topMatch = matches[0];
    const agent_prompt =
      topMatch && (topMatch.similarity ?? 0) >= 0.42
        ? `Use the marimowiz MCP server to pull and open lesson "${topMatch.slug}" and start the Socratic warm-up with me.`
        : `Use the marimowiz MCP server to create a new interactive Socratic Marimo lesson about "${query}" — start with 2-3 intuition-check questions before building the notebook.`;

    return jsonResponse({ matches, agent_prompt });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[learn-search] error:", message);
    return jsonResponse({ error: message }, 500);
  }
});
